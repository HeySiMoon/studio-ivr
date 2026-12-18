import { FFmpeg } from '@ffmpeg/ffmpeg';
import { isSingleFile, wasmGzipBase64, workerCode } from 'virtual:ffmpeg-assets';
import {
  DEFAULT_MIXING_CONFIG,
  IVR_CONSTANTS,
  MixingConfig,
  MixResult,
  sanitizeCompanyFilename,
  sanitizeFileSuffix,
  WavCodec,
} from '../types/ivr';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadPromise: Promise<FFmpeg> | null = null;
let ffmpegMutex: Promise<void> = Promise.resolve();

async function runWithLock<T>(task: () => Promise<T>): Promise<T> {
  let release: () => void = () => {};
  const previous = ffmpegMutex;
  ffmpegMutex = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await task();
  } finally {
    release();
  }
}

async function decodeGzipBase64ToWasmBytes(b64: string): Promise<Uint8Array> {
  const binary = atob(b64);
  const gzBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    gzBytes[i] = binary.charCodeAt(i);
  }
  const stream = new Blob([gzBytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const decompressed = await new Response(stream).arrayBuffer();
  return new Uint8Array(decompressed);
}

export async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }

  if (!ffmpegLoadPromise) {
    ffmpegLoadPromise = (async () => {
      const ffmpeg = new FFmpeg();
      if (isSingleFile) {
        const wasmBytes = await decodeGzipBase64ToWasmBytes(wasmGzipBase64);
        const classWorkerURL = URL.createObjectURL(
          new Blob([workerCode], { type: 'text/javascript' })
        );
        const wasmURL = URL.createObjectURL(
          new Blob([wasmBytes.buffer as ArrayBuffer], { type: 'application/wasm' })
        );
        await ffmpeg.load({
          classWorkerURL,
          coreURL: 'ffmpeg-core.js',
          wasmURL,
        });
      } else {
        const baseOrigin = window.location.origin;
        await ffmpeg.load({
          coreURL: `${baseOrigin}/ffmpeg/ffmpeg-core.js`,
          wasmURL: `${baseOrigin}/ffmpeg/ffmpeg-core.wasm`,
        });
      }
      ffmpegInstance = ffmpeg;
      return ffmpeg;
    })().catch((err) => {
      ffmpegLoadPromise = null;
      throw err;
    });
  }

  return ffmpegLoadPromise;
}

async function decodeDurationWithWebAudio(bytes: Uint8Array): Promise<number | null> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  const ctx = new AudioCtx();
  try {
    const copy = bytes.slice().buffer;
    const audioBuffer = await ctx.decodeAudioData(copy);
    return Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0
      ? audioBuffer.duration
      : null;
  } catch {
    return null;
  } finally {
    await ctx.close().catch(() => {});
  }
}

async function probeDurationWithFFprobe(ffmpeg: FFmpeg, fsName: string): Promise<number> {
  const outTxt = `dur_${Date.now()}.txt`;
  try {
    const code = await ffmpeg.ffprobe([
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      fsName,
      '-o',
      outTxt,
    ]);
    if (code === 0) {
      const raw = await ffmpeg.readFile(outTxt, 'utf8');
      const parsed = parseFloat(String(raw).trim());
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback handled below
  } finally {
    await ffmpeg.deleteFile(outTxt).catch(() => {});
  }
  throw new Error(`Impossibile determinare la durata del file audio (${fsName}).`);
}

function buildSilenceWav(durationSec: number, sampleRate = 44100, channels = 2): Uint8Array {
  const safeDuration = Math.max(0.5, durationSec);
  const numSamples = Math.max(1, Math.round(safeDuration * sampleRate));
  const dataByteLength = numSamples * channels * 2;
  const wav = new Uint8Array(44 + dataByteLength);
  const view = new DataView(wav.buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      wav[offset + i] = str.charCodeAt(i);
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);
  return wav;
}

export async function createSimulatedVoiceTrack(
  durationSec: number = DEFAULT_MIXING_CONFIG.simulatedVoiceSec
): Promise<{ bytes: Uint8Array; extension: string }> {
  const safeDuration = Math.max(1, Number.isFinite(durationSec) ? durationSec : 5);
  return runWithLock(async () => {
    const ffmpeg = await getFFmpeg();
    const outName = `sim_voice_${Date.now()}.wav`;
    try {
      const exitCode = await ffmpeg.exec([
        '-f',
        'lavfi',
        '-i',
        'anullsrc=r=44100:cl=stereo',
        '-t',
        String(safeDuration),
        '-c:a',
        'pcm_s16le',
        outName,
      ]);
      if (exitCode !== 0) {
        return { bytes: buildSilenceWav(safeDuration), extension: 'wav' };
      }
      const data = await ffmpeg.readFile(outName);
      if (data instanceof Uint8Array && data.byteLength > 44) {
        return { bytes: data, extension: 'wav' };
      }
      return { bytes: buildSilenceWav(safeDuration), extension: 'wav' };
    } catch {
      return { bytes: buildSilenceWav(safeDuration), extension: 'wav' };
    } finally {
      await ffmpeg.deleteFile(outName).catch(() => {});
    }
  });
}

export async function mixIvrAudio(params: {
  companyName: string;
  musicBytes: Uint8Array;
  musicExtension: string;
  voiceBytes: Uint8Array;
  voiceExtension: string;
  codec: WavCodec;
  mixing?: MixingConfig;
  voiceSource: 'gemini' | 'local' | 'simulated';
  musicSource: 'itunes' | 'local';
  onProgress?: (ratio: number) => void;
}): Promise<MixResult> {
  const {
    companyName,
    musicBytes,
    musicExtension,
    voiceBytes,
    voiceExtension,
    codec,
    mixing = DEFAULT_MIXING_CONFIG,
    voiceSource,
    musicSource,
    onProgress,
  } = params;

  const introSec = Math.max(
    0,
    Number.isFinite(mixing.introSec) ? mixing.introSec : DEFAULT_MIXING_CONFIG.introSec
  );
  const requestedFadeIn = Math.max(
    0,
    Number.isFinite(mixing.fadeinSec) ? mixing.fadeinSec : DEFAULT_MIXING_CONFIG.fadeinSec
  );
  const effectiveFadeIn = introSec > 0 ? Math.min(requestedFadeIn, introSec) : 0;
  const musicVolumeDb = Math.max(
    -24,
    Math.min(
      6,
      Number.isFinite(mixing.musicVolumeDb)
        ? mixing.musicVolumeDb
        : DEFAULT_MIXING_CONFIG.musicVolumeDb
    )
  );
  const duckingDb = Math.max(
    -40,
    Math.min(
      0,
      Number.isFinite(mixing.duckingDb) ? mixing.duckingDb : DEFAULT_MIXING_CONFIG.duckingDb
    )
  );
  const fadeoutSec = Math.max(
    0,
    Number.isFinite(mixing.fadeoutSec) ? mixing.fadeoutSec : DEFAULT_MIXING_CONFIG.fadeoutSec
  );
  const cleanSuffix = sanitizeFileSuffix(mixing.fileSuffix);

  return runWithLock(async () => {
    const ffmpeg = await getFFmpeg();
    const progressListener = ({ progress }: { progress: number }) => {
      if (onProgress && Number.isFinite(progress)) {
        onProgress(Math.max(0, Math.min(1, progress)));
      }
    };
    ffmpeg.on('progress', progressListener);

    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const musicFsName = `in_music_${uid}.${musicExtension || 'm4a'}`;
    const voiceFsName = `in_voice_${uid}.${voiceExtension || 'wav'}`;
    const outputFsName = `out_ivr_${uid}.wav`;

    const lastLogs: string[] = [];
    const logListener = ({ message }: { message: string }) => {
      lastLogs.push(message);
      if (lastLogs.length > 25) lastLogs.shift();
    };
    ffmpeg.on('log', logListener);

    try {
      const musicCopy = musicBytes.slice();
      const voiceCopy = voiceBytes.slice();

      await ffmpeg.writeFile(musicFsName, musicCopy);
      await ffmpeg.writeFile(voiceFsName, voiceCopy);

      let voiceDuration = await decodeDurationWithWebAudio(voiceBytes);
      if (voiceDuration === null) {
        voiceDuration = await probeDurationWithFFprobe(ffmpeg, voiceFsName);
      }

      let musicDuration = await decodeDurationWithWebAudio(musicBytes);
      if (musicDuration === null) {
        musicDuration = await probeDurationWithFFprobe(ffmpeg, musicFsName).catch(() => 30.0);
      }

      const fineVoce = introSec + voiceDuration;
      const durataTotale = fineVoce + fadeoutSec;
      const needsLoop = durataTotale > musicDuration + 0.1;

      const delayMs = Math.round(introSec * 1000);
      const baseGain = Math.pow(10, musicVolumeDb / 20);
      const duckGain = Math.pow(10, duckingDb / 20);
      const targetDuckedGain = baseGain * duckGain;
      const rampSec = introSec >= 0.6 ? 0.35 : introSec > 0.1 ? introSec * 0.4 : 0;
      const tDuckStart = Math.max(0, introSec - rampSec);
      const tDuckEnd = introSec;

      const fadeInFilter =
        effectiveFadeIn > 0.01
          ? `,afade=t=in:st=0:d=${effectiveFadeIn.toFixed(3)}:curve=qsin`
          : '';
      const fadeOutFilter =
        fadeoutSec > 0.01
          ? `,afade=t=out:st=${fineVoce.toFixed(3)}:d=${fadeoutSec.toFixed(3)}:curve=qsin`
          : '';

      const volumeFilter =
        duckingDb >= -0.05 || rampSec <= 0.01
          ? `,volume=${targetDuckedGain.toFixed(6)}`
          : `,volume='if(lt(t,${tDuckStart.toFixed(3)}),${baseGain.toFixed(6)},if(lt(t,${tDuckEnd.toFixed(3)}),${baseGain.toFixed(6)}*(1-(1-${duckGain.toFixed(6)})*(t-${tDuckStart.toFixed(3)})/${rampSec.toFixed(3)}),${targetDuckedGain.toFixed(6)}))':eval=frame`;

      const voiceDynamicFilter =
        voiceSource !== 'simulated'
          ? ',acompressor=threshold=-18dB:ratio=2.5:attack=15:release=150:makeup=1.5dB'
          : '';

      const filterComplex =
        `[0:a]atrim=0:${durataTotale.toFixed(3)},asetpts=PTS-STARTPTS,highpass=f=80${fadeInFilter}${volumeFilter}${fadeOutFilter}[musica];` +
        `[1:a]highpass=f=80${voiceDynamicFilter},adelay=${delayMs}|${delayMs}[voce];` +
        `[musica][voce]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95:attack=5:release=50[out]`;

      const execArgs: string[] = [];
      if (needsLoop) {
        execArgs.push('-stream_loop', '-1');
      }
      execArgs.push(
        '-i',
        musicFsName,
        '-i',
        voiceFsName,
        '-filter_complex',
        filterComplex,
        '-map',
        '[out]',
        '-ar',
        String(IVR_CONSTANTS.SAMPLE_RATE),
        '-ac',
        String(IVR_CONSTANTS.CHANNELS),
        '-c:a',
        codec,
        outputFsName
      );

      const exitCode = await ffmpeg.exec(execArgs);

      if (exitCode !== 0) {
        const tail = lastLogs.slice(-4).join(' | ');
        throw new Error(`Elaborazione FFmpeg non riuscita (codice ${exitCode}). ${tail}`);
      }

      const outputData = await ffmpeg.readFile(outputFsName);
      if (!(outputData instanceof Uint8Array)) {
        throw new Error('Output audio FFmpeg non valido.');
      }

      const wavBlob = new Blob([outputData.slice().buffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(wavBlob);
      const safeCompany = sanitizeCompanyFilename(companyName);
      const fileName = `${safeCompany}${cleanSuffix}.wav`;

      return {
        blob: wavBlob,
        url,
        fileName,
        voiceDurationSec: voiceDuration,
        musicDurationSec: musicDuration,
        totalDurationSec: durataTotale,
        introSec,
        fadeinSec: effectiveFadeIn,
        fadeoutSec,
        duckingDb,
        codec,
        voiceSource,
        musicSource,
      };
    } finally {
      ffmpeg.off('progress', progressListener);
      ffmpeg.off('log', logListener);
      await ffmpeg.deleteFile(musicFsName).catch(() => {});
      await ffmpeg.deleteFile(voiceFsName).catch(() => {});
      await ffmpeg.deleteFile(outputFsName).catch(() => {});
    }
  });
}
