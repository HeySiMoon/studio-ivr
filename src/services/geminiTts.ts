import { DEFAULT_TTS_STYLE, IVR_CONSTANTS, VoiceName } from '../types/ivr';
import { getGeminiApiKeyFromCookie } from './cookies';

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hasRiffHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46    // F
  );
}

function hasMp3Header(bytes: Uint8Array): boolean {
  return (
    (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  );
}

function hasOggHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x4f &&
    bytes[1] === 0x67 &&
    bytes[2] === 0x67 &&
    bytes[3] === 0x53
  );
}

function wrapPcm16AsWav(pcmBytes: Uint8Array, sampleRate = 24000, channels = 1): Uint8Array {
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const wav = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wav.buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      wav[offset + i] = str.charCodeAt(i);
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, pcmBytes.length, true);
  wav.set(pcmBytes, 44);
  return wav;
}

function detectExtension(bytes: Uint8Array, mimeType?: string): string {
  if (hasRiffHeader(bytes)) return 'wav';
  if (hasMp3Header(bytes)) return 'mp3';
  if (hasOggHeader(bytes)) return 'ogg';
  if (mimeType?.includes('mpeg') || mimeType?.includes('mp3')) return 'mp3';
  if (mimeType?.includes('ogg')) return 'ogg';
  return 'wav';
}

interface CachedTtsAudio {
  bytes: Uint8Array;
  extension: string;
}

const MAX_TTS_CACHE_ENTRIES = 50;
const ttsAudioCache = new Map<string, CachedTtsAudio>();

function buildTtsCacheKey(params: {
  text: string;
  voice: VoiceName;
  style?: string;
}): string {
  const cleanText = params.text.trim();
  const cleanStyle = (params.style ?? DEFAULT_TTS_STYLE).trim();
  return JSON.stringify([cleanText, params.voice, cleanStyle]);
}

function getCachedTtsEntry(key: string): CachedTtsAudio | undefined {
  const entry = ttsAudioCache.get(key);
  if (!entry) return undefined;
  // Refresh LRU recency
  ttsAudioCache.delete(key);
  ttsAudioCache.set(key, entry);
  return entry;
}

function setCachedTtsEntry(key: string, value: CachedTtsAudio): void {
  if (ttsAudioCache.has(key)) {
    ttsAudioCache.delete(key);
  } else if (ttsAudioCache.size >= MAX_TTS_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttsAudioCache.delete(oldestKey);
    }
  }
  ttsAudioCache.set(key, {
    bytes: value.bytes.slice(),
    extension: value.extension,
  });
}

export function hasCachedGeminiVoice(params: {
  text: string;
  voice: VoiceName;
  style?: string;
}): boolean {
  if (!params.text.trim()) return false;
  return ttsAudioCache.has(buildTtsCacheKey(params));
}

export async function generateGeminiVoice(params: {
  text: string;
  voice: VoiceName;
  style?: string;
  apiKey?: string;
}): Promise<{ bytes: Uint8Array; extension: string; fromCache: boolean }> {
  const { text, voice, style, apiKey } = params;
  const cacheKey = buildTtsCacheKey({ text, voice, style });
  const cached = getCachedTtsEntry(cacheKey);
  if (cached) {
    return {
      bytes: cached.bytes.slice(),
      extension: cached.extension,
      fromCache: true,
    };
  }

  const resolvedKey = (apiKey ?? getGeminiApiKeyFromCookie()).trim();

  if (!resolvedKey) {
    throw new Error(
      'API key Gemini mancante. Configurala cliccando sul pulsante in alto a destra.'
    );
  }

  const trimmedStyle = (style ?? DEFAULT_TTS_STYLE).trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${IVR_CONSTANTS.MODEL_TTS}:generateContent`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 45000);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': resolvedKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                ...(trimmedStyle ? { speechMetadata: { style: trimmedStyle } } : {}),
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: voice,
              },
            },
          },
        },
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Timeout della richiesta TTS (oltre 45 secondi).');
    }
    throw new Error('Errore di rete durante la chiamata alle API Gemini.');
  } finally {
    window.clearTimeout(timeoutId);
  }

  let data: GeminiGenerateContentResponse = {};
  try {
    data = (await response.json()) as GeminiGenerateContentResponse;
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      data.error?.message ||
        `Errore Gemini TTS (${response.status}): ${response.statusText}`
    );
  }

  let audioBase64: string | undefined;
  let mimeType: string | undefined;

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.inlineData?.data) {
      audioBase64 = part.inlineData.data;
      mimeType = part.inlineData.mimeType;
      break;
    }
  }

  if (!audioBase64) {
    throw new Error('Nessun dato audio ricevuto nella risposta di Gemini.');
  }

  let bytes = decodeBase64ToBytes(audioBase64);

  if (
    !hasRiffHeader(bytes) &&
    !hasMp3Header(bytes) &&
    !hasOggHeader(bytes) &&
    (!mimeType ||
      mimeType.toLowerCase().includes('l16') ||
      mimeType.toLowerCase().includes('pcm'))
  ) {
    const rateMatch = mimeType?.match(/rate=(\d+)/i);
    const rate = rateMatch ? Number(rateMatch[1]) : 24000;
    bytes = wrapPcm16AsWav(bytes, rate, 1);
    setCachedTtsEntry(cacheKey, { bytes, extension: 'wav' });
    return { bytes, extension: 'wav', fromCache: false };
  }

  const extension = detectExtension(bytes, mimeType);
  setCachedTtsEntry(cacheKey, { bytes, extension });
  return { bytes, extension, fromCache: false };
}
