import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileAudio,
  Info,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { createSimulatedVoiceTrack, mixIvrAudio } from '../services/audioProcessor';
import { generateGeminiVoice, hasCachedGeminiVoice } from '../services/geminiTts';
import { downloadItunesPreview, searchItunesTracks } from '../services/itunes';
import {
  DEFAULT_TTS_STYLE,
  ITunesTrack,
  MixingConfig,
  MixResult,
  VOICE_OPTIONS,
  VoiceName,
  WavCodec,
} from '../types/ivr';
import { MixingFields } from './MixingFields';
import { AudioPipelineModal } from './AudioPipelineModal';

interface SingleStudioProps {
  apiKey: string;
  onOpenSettings: () => void;
  selectedVoice: VoiceName;
  onVoiceChange: (v: VoiceName) => void;
  ttsStyle: string;
  onTtsStyleChange: (s: string) => void;
  codec: WavCodec;
  onCodecChange: (c: WavCodec) => void;
  mixing: MixingConfig;
  onMixingChange: (next: MixingConfig) => void;
}

export function SingleStudio({
  apiKey,
  onOpenSettings,
  selectedVoice,
  onVoiceChange,
  ttsStyle,
  onTtsStyleChange,
  codec,
  onCodecChange,
  mixing,
  onMixingChange,
}: SingleStudioProps) {
  const [companyName, setCompanyName] = useState('Studio Rossi');
  const [voiceMode, setVoiceMode] = useState<'tts' | 'file'>('tts');
  const [ttsText, setTtsText] = useState(
    'Benvenuti in Studio Rossi. <short pause> Tutti i nostri operatori sono al momento occupati. <breath> La preghiamo di attendere in linea, risponderemo il prima possibile.'
  );
  const [localVoiceFile, setLocalVoiceFile] = useState<File | null>(null);
  const [localVoiceUrl, setLocalVoiceUrl] = useState<string | null>(null);

  const [musicMode, setMusicMode] = useState<'itunes' | 'file'>('itunes');
  const [itunesQuery, setItunesQuery] = useState('');
  const [itunesResults, setItunesResults] = useState<ITunesTrack[]>([]);
  const [isSearchingMusic, setIsSearchingMusic] = useState(false);
  const [musicSearchError, setMusicSearchError] = useState('');
  const [selectedTrack, setSelectedTrack] = useState<ITunesTrack | null>(null);
  const [previewPlayingId, setPreviewPlayingId] = useState<number | null>(null);

  const [localMusicFile, setLocalMusicFile] = useState<File | null>(null);
  const [localMusicUrl, setLocalMusicUrl] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [ffmpegProgress, setFfmpegProgress] = useState(0);
  const [generationError, setGenerationError] = useState('');
  const [mixResult, setMixResult] = useState<MixResult | null>(null);
  const [isPipelineInfoOpen, setIsPipelineInfoOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (localVoiceUrl) URL.revokeObjectURL(localVoiceUrl);
    };
  }, [localVoiceUrl]);

  useEffect(() => {
    return () => {
      if (localMusicUrl) URL.revokeObjectURL(localMusicUrl);
    };
  }, [localMusicUrl]);

  useEffect(() => {
    return () => {
      if (mixResult?.url) URL.revokeObjectURL(mixResult.url);
    };
  }, [mixResult]);

  useEffect(() => {
    const audioEl = previewAudioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
    };
  }, []);

  const insertInlineTag = (tag: '<short pause>' | '<breath>') => {
    const el = textareaRef.current;
    if (!el) {
      setTtsText((prev) => (prev ? `${prev} ${tag}` : tag));
      return;
    }
    const start = el.selectionStart ?? ttsText.length;
    const end = el.selectionEnd ?? ttsText.length;
    const before = ttsText.slice(0, start);
    const after = ttsText.slice(end);
    const prefixSpace =
      before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : '';
    const suffixSpace =
      after.length > 0 && !after.startsWith(' ') && !after.startsWith('\n') ? ' ' : '';
    const updated = `${before}${prefixSpace}${tag}${suffixSpace}${after}`;
    setTtsText(updated);

    requestAnimationFrame(() => {
      const nextCursor = start + prefixSpace.length + tag.length + suffixSpace.length;
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleLocalVoiceChange = (file: File | null) => {
    if (localVoiceUrl) URL.revokeObjectURL(localVoiceUrl);
    if (!file) {
      setLocalVoiceFile(null);
      setLocalVoiceUrl(null);
      return;
    }
    setLocalVoiceFile(file);
    setLocalVoiceUrl(URL.createObjectURL(file));
  };

  const handleLocalMusicChange = (file: File | null) => {
    if (localMusicUrl) URL.revokeObjectURL(localMusicUrl);
    if (!file) {
      setLocalMusicFile(null);
      setLocalMusicUrl(null);
      return;
    }
    setLocalMusicFile(file);
    setLocalMusicUrl(URL.createObjectURL(file));
  };

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPreviewPlayingId(null);
  };

  const runItunesSearch = async () => {
    const q = itunesQuery.trim();
    if (!q) return;

    setIsSearchingMusic(true);
    setMusicSearchError('');
    stopPreviewAudio();

    try {
      const tracks = await searchItunesTracks(q, 5);
      setItunesResults(tracks);
      if (tracks.length === 0) {
        setMusicSearchError(`Nessun brano trovato su iTunes per "${q}".`);
      } else if (!selectedTrack) {
        setSelectedTrack(tracks[0]);
      }
    } catch (err) {
      setMusicSearchError(
        err instanceof Error ? err.message : 'Errore durante la ricerca su iTunes.'
      );
    } finally {
      setIsSearchingMusic(false);
    }
  };

  const toggleTrackPreview = (track: ITunesTrack) => {
    const audio = previewAudioRef.current;
    if (!audio) return;

    if (previewPlayingId === track.trackId) {
      stopPreviewAudio();
      return;
    }

    audio.src = track.previewUrl;
    audio.play().catch(() => {
      setPreviewPlayingId(null);
    });
    setPreviewPlayingId(track.trackId);
  };

  const hasMusicSelected =
    (musicMode === 'itunes' && Boolean(selectedTrack)) ||
    (musicMode === 'file' && Boolean(localMusicFile));

  const willUseSimulatedVoice =
    (voiceMode === 'tts' && ttsText.trim().length === 0) ||
    (voiceMode === 'file' && !localVoiceFile);

  const handleGenerate = async () => {
    setGenerationError('');
    if (!hasMusicSelected) {
      setGenerationError('Seleziona un brano musicale da iTunes o carica un file audio locale.');
      return;
    }

    const isUsingTts = voiceMode === 'tts' && ttsText.trim().length > 0;
    const isTtsCached =
      isUsingTts &&
      hasCachedGeminiVoice({
        text: ttsText,
        voice: selectedVoice,
        style: ttsStyle,
      });

    if (isUsingTts && !isTtsCached && !apiKey.trim()) {
      setGenerationError('Configura la tua chiave API Gemini per generare la voce.');
      onOpenSettings();
      return;
    }

    stopPreviewAudio();
    setIsGenerating(true);
    setFfmpegProgress(0);

    try {
      let voiceBytes: Uint8Array;
      let voiceExt: string;
      let voiceSource: 'gemini' | 'local' | 'simulated';

      if (isUsingTts) {
        setStageMessage(
          isTtsCached
            ? 'Riutilizzo voce Gemini già generata...'
            : `Generazione voce Gemini (${selectedVoice})...`
        );
        const ttsRes = await generateGeminiVoice({
          text: ttsText.trim(),
          voice: selectedVoice,
          style: ttsStyle,
          apiKey,
        });
        voiceBytes = ttsRes.bytes;
        voiceExt = ttsRes.extension;
        voiceSource = 'gemini';
      } else if (voiceMode === 'file' && localVoiceFile) {
        setStageMessage('Lettura file voce locale...');
        const buf = await localVoiceFile.arrayBuffer();
        voiceBytes = new Uint8Array(buf);
        const nameParts = localVoiceFile.name.split('.');
        voiceExt = nameParts.length > 1 ? nameParts.pop()!.toLowerCase() : 'mp3';
        voiceSource = 'local';
      } else {
        setStageMessage(`Creazione traccia silenziosa (${mixing.simulatedVoiceSec} s)...`);
        const sim = await createSimulatedVoiceTrack(mixing.simulatedVoiceSec);
        voiceBytes = sim.bytes;
        voiceExt = sim.extension;
        voiceSource = 'simulated';
      }

      let musicBytes: Uint8Array;
      let musicExt: string;
      let musicSource: 'itunes' | 'local';

      if (musicMode === 'itunes' && selectedTrack) {
        setStageMessage(`Download anteprima iTunes (${selectedTrack.trackName})...`);
        const dl = await downloadItunesPreview(selectedTrack.previewUrl);
        musicBytes = dl.bytes;
        musicExt = dl.extension;
        musicSource = 'itunes';
      } else if (musicMode === 'file' && localMusicFile) {
        setStageMessage('Lettura file musicale locale...');
        const buf = await localMusicFile.arrayBuffer();
        musicBytes = new Uint8Array(buf);
        const nameParts = localMusicFile.name.split('.');
        musicExt = nameParts.length > 1 ? nameParts.pop()!.toLowerCase() : 'mp3';
        musicSource = 'local';
      } else {
        throw new Error('Nessuna sorgente musicale valida selezionata.');
      }

      setStageMessage('Elaborazione audio nel browser...');
      const result = await mixIvrAudio({
        companyName: companyName || 'messaggio',
        musicBytes,
        musicExtension: musicExt,
        voiceBytes,
        voiceExtension: voiceExt,
        codec,
        mixing,
        voiceSource,
        musicSource,
        onProgress: (ratio) => setFfmpegProgress(ratio),
      });

      setMixResult((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return result;
      });
    } catch (err) {
      setGenerationError(
        err instanceof Error ? err.message : 'Errore imprevisto durante la generazione del messaggio.'
      );
    } finally {
      setIsGenerating(false);
      setStageMessage('');
    }
  };

  return (
    <div className="space-y-6">
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewPlayingId(null)}
        onError={() => setPreviewPlayingId(null)}
      />

      <div className="border-b border-slate-200 pb-4">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Composizione messaggio centralino
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Colonna sinistra: azienda e voce */}
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Mic className="h-4 w-4 text-sky-600 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Identità azienda e voce
              </h2>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setVoiceMode('tts')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  voiceMode === 'tts'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sintesi Gemini TTS
              </button>
              <button
                type="button"
                onClick={() => setVoiceMode('file')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  voiceMode === 'file'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                File voce locale
              </button>
            </div>
          </div>

          <div className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="company-name"
                className="block text-sm font-medium text-slate-700"
              >
                Nome azienda
              </label>
              <input
                id="company-name"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Es. Studio Rossi"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              />
            </div>

            {voiceMode === 'tts' ? (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="voice-select"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Voce TTS
                    </label>
                    <select
                      id="voice-select"
                      value={selectedVoice}
                      onChange={(e) => onVoiceChange(e.target.value as VoiceName)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 cursor-pointer"
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} ({v.gender}): {v.description}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="voice-style"
                        className="block text-sm font-medium text-slate-700"
                      >
                        Stile vocale
                      </label>
                      {ttsStyle !== DEFAULT_TTS_STYLE && (
                        <button
                          type="button"
                          onClick={() => onTtsStyleChange(DEFAULT_TTS_STYLE)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Ripristina</span>
                        </button>
                      )}
                    </div>
                    <input
                      id="voice-style"
                      type="text"
                      value={ttsStyle}
                      onChange={(e) => onTtsStyleChange(e.target.value)}
                      placeholder={DEFAULT_TTS_STYLE}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="tts-textarea"
                      className="block text-sm font-medium text-slate-700"
                    >
                      Testo del messaggio
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => insertInlineTag('<short pause>')}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:border-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        + &lt;short pause&gt;
                      </button>
                      <button
                        type="button"
                        onClick={() => insertInlineTag('<breath>')}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:border-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        + &lt;breath&gt;
                      </button>
                    </div>
                  </div>

                  <textarea
                    ref={textareaRef}
                    id="tts-textarea"
                    rows={5}
                    value={ttsText}
                    onChange={(e) => setTtsText(e.target.value)}
                    placeholder="Inserisci il testo del messaggio..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  />
                </div>
              </>
            ) : (
              <div>
                <span className="block text-sm font-medium text-slate-700">
                  File audio voce (.mp3 o .wav)
                </span>
                <label className="mt-1.5 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition-colors hover:border-sky-500 hover:bg-sky-50/30 cursor-pointer">
                  <Upload className="h-6 w-6 text-slate-400" />
                  <span className="mt-2 text-sm font-medium text-slate-700">
                    {localVoiceFile ? localVoiceFile.name : 'Seleziona un file audio'}
                  </span>
                  <input
                    type="file"
                    accept=".mp3,.wav,.m4a,.ogg,audio/*"
                    className="sr-only"
                    onChange={(e) => handleLocalVoiceChange(e.target.files?.[0] ?? null)}
                  />
                </label>

                {localVoiceFile && localVoiceUrl && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <FileAudio className="h-4 w-4 text-sky-600 shrink-0" />
                      <audio controls src={localVoiceUrl} className="h-8 w-full max-w-xs" />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLocalVoiceChange(null)}
                      aria-label="Rimuovi file voce"
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {willUseSimulatedVoice && (
              <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <Info className="mt-0.5 h-4 w-4 text-slate-500 shrink-0" />
                <span>
                  Nessuna voce inserita: verrà simulata una traccia silenziosa di{' '}
                  <strong className="font-semibold text-slate-800">{mixing.simulatedVoiceSec} s</strong>.
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Colonna destra: musica ed esportazione */}
        <section className="lg:col-span-6 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <Music className="h-4 w-4 text-sky-600 shrink-0" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Musica di sottofondo
                </h2>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMusicMode('itunes')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    musicMode === 'itunes'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cerca su iTunes
                </button>
                <button
                  type="button"
                  onClick={() => setMusicMode('file')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    musicMode === 'file'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  File musicale locale
                </button>
              </div>
            </div>

            {musicMode === 'itunes' ? (
              <div className="mt-5 space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runItunesSearch();
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={itunesQuery}
                      onChange={(e) => setItunesQuery(e.target.value)}
                      placeholder="Titolo brano o artista..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearchingMusic || !itunesQuery.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isSearchingMusic ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>Cerca</span>
                  </button>
                </form>

                {musicSearchError && (
                  <p className="text-xs font-medium text-red-600">{musicSearchError}</p>
                )}

                {isSearchingMusic ? (
                  <div className="space-y-2.5 pt-1">
                    {[1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 animate-pulse"
                      >
                        <div className="h-11 w-11 rounded-md bg-slate-200 shrink-0" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3.5 w-1/2 rounded bg-slate-200" />
                          <div className="h-3 w-1/3 rounded bg-slate-100" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : itunesResults.length > 0 ? (
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {itunesResults.map((track) => {
                      const isSelected = selectedTrack?.trackId === track.trackId;
                      const isPlaying = previewPlayingId === track.trackId;
                      return (
                        <li
                          key={track.trackId}
                          className={`flex items-center justify-between gap-3 p-3 transition-colors ${
                            isSelected ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            {track.artworkUrl100 ? (
                              <img
                                src={track.artworkUrl100}
                                alt={track.trackName}
                                referrerPolicy="no-referrer"
                                className="h-11 w-11 rounded-md object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="flex h-11 w-11 items-center justify-center rounded-md bg-slate-100 text-slate-400 shrink-0">
                                <Music className="h-4 w-4" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-slate-900">
                                {track.trackName}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {track.artistName}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleTrackPreview(track)}
                              aria-label={isPlaying ? 'Pausa anteprima' : 'Ascolta anteprima'}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                            >
                              {isPlaying ? (
                                <Pause className="h-3.5 w-3.5 text-sky-600" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setSelectedTrack(track)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-600 text-white'
                                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {isSelected && <Check className="h-3.5 w-3.5" />}
                              <span>{isSelected ? 'Selezionata' : 'Seleziona'}</span>
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                    <Music className="mx-auto h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-medium text-slate-600">
                      Cerca un brano su iTunes
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-5">
                <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition-colors hover:border-sky-500 hover:bg-sky-50/30 cursor-pointer">
                  <Upload className="h-6 w-6 text-slate-400" />
                  <span className="mt-2 text-sm font-medium text-slate-700">
                    {localMusicFile ? localMusicFile.name : 'Seleziona un file musicale'}
                  </span>
                  <input
                    type="file"
                    accept=".mp3,.wav,.m4a,.aac,.ogg,audio/*"
                    className="sr-only"
                    onChange={(e) => handleLocalMusicChange(e.target.files?.[0] ?? null)}
                  />
                </label>

                {localMusicFile && localMusicUrl && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Music className="h-4 w-4 text-sky-600 shrink-0" />
                      <audio controls src={localMusicUrl} className="h-8 w-full max-w-xs" />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleLocalMusicChange(null)}
                      aria-label="Rimuovi brano locale"
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Esportazione e mastering */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <Volume2 className="h-4 w-4 text-sky-600 shrink-0" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Esportazione e mastering
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setIsPipelineInfoOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-800 hover:underline cursor-pointer shrink-0"
              >
                <Info className="h-3.5 w-3.5" />
                <span>Come viene elaborato l&apos;audio</span>
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="codec-select"
                  className="block text-sm font-medium text-slate-700"
                >
                  Codec audio centralino
                </label>
                <select
                  id="codec-select"
                  value={codec}
                  onChange={(e) => onCodecChange(e.target.value as WavCodec)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 cursor-pointer"
                >
                  <option value="pcm_s16le">
                    pcm_s16le: standard Asterisk, FreePBX, 3CX (16-bit PCM)
                  </option>
                  <option value="pcm_alaw">
                    pcm_alaw: G.711 A-law (standard telecom europei)
                  </option>
                </select>
              </div>

              <MixingFields
                value={mixing}
                onChange={onMixingChange}
                disabled={isGenerating}
              />

              {generationError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{generationError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || !hasMusicSelected}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{stageMessage || 'Elaborazione in corso...'}</span>
                  </>
                ) : (
                  <span>Genera messaggio centralino</span>
                )}
              </button>

              {isGenerating && ffmpegProgress > 0 && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full bg-sky-600 transition-all duration-150"
                      style={{ width: `${Math.round(ffmpegProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {mixResult && (
              <div className="mt-6 border-t border-slate-200 pt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Messaggio pronto per centralino
                  </h3>
                  <a
                    href={mixResult.url}
                    download={mixResult.fileName}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Scarica {mixResult.fileName}</span>
                  </a>
                </div>

                {mixResult.warning && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-600 shrink-0" />
                    <span>{mixResult.warning}</span>
                  </div>
                )}

                <audio controls src={mixResult.url} className="w-full" />

                <div className="space-y-1.5">
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{
                        width: `${(mixResult.introSec / Math.max(mixResult.totalDurationSec, 1)) * 100}%`,
                      }}
                      className="bg-slate-400"
                    />
                    <div
                      style={{
                        width: `${(mixResult.voiceDurationSec / Math.max(mixResult.totalDurationSec, 1)) * 100}%`,
                      }}
                      className="bg-sky-600"
                    />
                    <div className="flex-1 bg-sky-200" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>Intro {mixResult.introSec} s</span>
                    <span>
                      Voce {mixResult.voiceDurationSec.toFixed(1)} s ({mixResult.duckingDb} dB)
                    </span>
                    <span>Dissolvenza {mixResult.fadeoutSec} s</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <AudioPipelineModal
        isOpen={isPipelineInfoOpen}
        onClose={() => setIsPipelineInfoOpen(false)}
      />
    </div>
  );
}
