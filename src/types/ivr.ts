export type VoiceName = 'Kore' | 'Orus' | 'Aoede' | 'Charon' | 'Fenrir' | 'Leda';

export type WavCodec = 'pcm_s16le' | 'pcm_alaw';

export interface VoiceOption {
  id: VoiceName;
  label: string;
  gender: 'femminile' | 'maschile';
  description: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  { id: 'Kore', label: 'Kore', gender: 'femminile', description: 'chiara ed equilibrata' },
  { id: 'Orus', label: 'Orus', gender: 'maschile', description: 'calda e autorevole' },
  { id: 'Aoede', label: 'Aoede', gender: 'femminile', description: 'melodiosa e fluida' },
  { id: 'Charon', label: 'Charon', gender: 'maschile', description: 'profonda e formale' },
  { id: 'Fenrir', label: 'Fenrir', gender: 'maschile', description: 'decisa e diretta' },
  { id: 'Leda', label: 'Leda', gender: 'femminile', description: 'cortese e naturale' },
];

export const DEFAULT_TTS_STYLE =
  'professionale, chiaro, cordiale e rassicurante da centralino aziendale';

export interface MixingConfig {
  introSec: number;
  fadeinSec: number;
  musicVolumeDb: number;
  duckingDb: number;
  fadeoutSec: number;
  simulatedVoiceSec: number;
  fileSuffix: string;
}

export const DEFAULT_MIXING_CONFIG: MixingConfig = {
  introSec: 2.0,
  fadeinSec: 1.4,
  musicVolumeDb: 0,
  duckingDb: -16,
  fadeoutSec: 3.0,
  simulatedVoiceSec: 5.0,
  fileSuffix: '_centralino',
};

export const IVR_CONSTANTS = {
  MODEL_TTS: 'gemini-3.8-flash-tts',
  SAMPLE_RATE: 8000,
  CHANNELS: 1,
} as const;

export interface ITunesTrack {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName: string;
  artworkUrl100: string;
  previewUrl: string;
  trackTimeMillis?: number;
}

export interface MixResult {
  blob: Blob;
  url: string;
  fileName: string;
  voiceDurationSec: number;
  musicDurationSec: number;
  totalDurationSec: number;
  introSec: number;
  fadeinSec: number;
  fadeoutSec: number;
  duckingDb: number;
  codec: WavCodec;
  voiceSource: 'gemini' | 'local' | 'simulated';
  musicSource: 'itunes' | 'local';
  warning?: string;
}

export interface BatchCsvRow {
  id: string;
  rowIndex: number;
  azienda: string;
  canzone: string;
  testo: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  errorMessage?: string;
  warning?: string;
  result?: MixResult;
}

export interface BatchLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export function sanitizeCompanyFilename(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'messaggio';
  return (
    trimmed
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '') || 'messaggio'
  );
}

export function sanitizeFileSuffix(suffix: string): string {
  return suffix.replace(/[\\/:*?"<>|]/g, '_').trim();
}
