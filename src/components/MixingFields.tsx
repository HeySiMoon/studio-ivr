import { useEffect, useId, useState } from 'react';
import { MixingConfig } from '../types/ivr';

interface MixingFieldsProps {
  value: MixingConfig;
  onChange: (next: MixingConfig) => void;
  disabled?: boolean;
}

export function MixingFields({ value, onChange, disabled = false }: MixingFieldsProps) {
  const baseId = useId();
  const [introDraft, setIntroDraft] = useState(String(value.introSec));
  const [fadeInDraft, setFadeInDraft] = useState(String(value.fadeinSec));
  const [musicVolDraft, setMusicVolDraft] = useState(String(value.musicVolumeDb));
  const [duckingDraft, setDuckingDraft] = useState(String(value.duckingDb));
  const [fadeDraft, setFadeDraft] = useState(String(value.fadeoutSec));
  const [silenceDraft, setSilenceDraft] = useState(String(value.simulatedVoiceSec));

  useEffect(() => {
    setIntroDraft(String(value.introSec));
  }, [value.introSec]);

  useEffect(() => {
    setFadeInDraft(String(value.fadeinSec));
  }, [value.fadeinSec]);

  useEffect(() => {
    setMusicVolDraft(String(value.musicVolumeDb));
  }, [value.musicVolumeDb]);

  useEffect(() => {
    setDuckingDraft(String(value.duckingDb));
  }, [value.duckingDb]);

  useEffect(() => {
    setFadeDraft(String(value.fadeoutSec));
  }, [value.fadeoutSec]);

  useEffect(() => {
    setSilenceDraft(String(value.simulatedVoiceSec));
  }, [value.simulatedVoiceSec]);

  const commitNumber = (
    raw: string,
    fallback: number,
    clamp: (n: number) => number,
    setter: (v: string) => void,
    field: keyof Omit<MixingConfig, 'fileSuffix'>
  ) => {
    const parsed = parseFloat(raw);
    const nextVal = Number.isFinite(parsed) ? clamp(parsed) : fallback;
    setter(String(nextVal));
    onChange({ ...value, [field]: nextVal });
  };

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      <div>
        <label
          htmlFor={`${baseId}-intro`}
          className="block text-xs font-medium text-slate-700"
        >
          Intro musica (sec)
        </label>
        <input
          id={`${baseId}-intro`}
          type="number"
          step="0.1"
          min="0"
          disabled={disabled}
          value={introDraft}
          onChange={(e) => {
            setIntroDraft(e.target.value);
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed >= 0) {
              onChange({ ...value, introSec: parsed });
            }
          }}
          onBlur={() =>
            commitNumber(introDraft, 2.0, (n) => Math.max(0, n), setIntroDraft, 'introSec')
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-50"
        />
      </div>

      <div>
        <label
          htmlFor={`${baseId}-fadein`}
          className="block text-xs font-medium text-slate-700"
        >
          Fade-in intro (sec)
        </label>
        <input
          id={`${baseId}-fadein`}
          type="number"
          step="0.1"
          min="0"
          disabled={disabled}
          value={fadeInDraft}
          onChange={(e) => {
            setFadeInDraft(e.target.value);
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed >= 0) {
              onChange({ ...value, fadeinSec: parsed });
            }
          }}
          onBlur={() =>
            commitNumber(fadeInDraft, 1.4, (n) => Math.max(0, n), setFadeInDraft, 'fadeinSec')
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-50"
        />
      </div>

      <div>
        <label
          htmlFor={`${baseId}-music-vol`}
          className="block text-xs font-medium text-slate-700"
        >
          Volume musica base (dB)
        </label>
        <input
          id={`${baseId}-music-vol`}
          type="number"
          step="1"
          min="-24"
          max="6"
          disabled={disabled}
          value={musicVolDraft}
          onChange={(e) => {
            setMusicVolDraft(e.target.value);
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed >= -24 && parsed <= 6) {
              onChange({ ...value, musicVolumeDb: parsed });
            }
          }}
          onBlur={() =>
            commitNumber(
              musicVolDraft,
              0,
              (n) => Math.max(-24, Math.min(6, n)),
              setMusicVolDraft,
              'musicVolumeDb'
            )
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-50"
        />
      </div>

      <div>
        <label
          htmlFor={`${baseId}-ducking`}
          className="block text-xs font-medium text-slate-700"
        >
          Volume sotto la voce (dB)
        </label>
        <input
          id={`${baseId}-ducking`}
          type="number"
          step="1"
          min="-40"
          max="0"
          disabled={disabled}
          value={duckingDraft}
          onChange={(e) => {
            setDuckingDraft(e.target.value);
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed >= -40 && parsed <= 0) {
              onChange({ ...value, duckingDb: parsed });
            }
          }}
          onBlur={() =>
            commitNumber(
              duckingDraft,
              -16,
              (n) => Math.max(-40, Math.min(0, n)),
              setDuckingDraft,
              'duckingDb'
            )
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-50"
        />
      </div>

      <div>
        <label
          htmlFor={`${baseId}-fade`}
          className="block text-xs font-medium text-slate-700"
        >
          Dissolvenza finale (sec)
        </label>
        <input
          id={`${baseId}-fade`}
          type="number"
          step="0.5"
          min="0"
          disabled={disabled}
          value={fadeDraft}
          onChange={(e) => {
            setFadeDraft(e.target.value);
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed >= 0) {
              onChange({ ...value, fadeoutSec: parsed });
            }
          }}
          onBlur={() =>
            commitNumber(fadeDraft, 3.0, (n) => Math.max(0, n), setFadeDraft, 'fadeoutSec')
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-50"
        />
      </div>

      <div>
        <label
          htmlFor={`${baseId}-silence`}
          className="block text-xs font-medium text-slate-700"
        >
          Silenzio se manca la voce (sec)
        </label>
        <input
          id={`${baseId}-silence`}
          type="number"
          step="0.5"
          min="1"
          disabled={disabled}
          value={silenceDraft}
          onChange={(e) => {
            setSilenceDraft(e.target.value);
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed >= 1) {
              onChange({ ...value, simulatedVoiceSec: parsed });
            }
          }}
          onBlur={() =>
            commitNumber(
              silenceDraft,
              5.0,
              (n) => Math.max(1, n),
              setSilenceDraft,
              'simulatedVoiceSec'
            )
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-50"
        />
      </div>

      <div className="sm:col-span-2">
        <label
          htmlFor={`${baseId}-suffix`}
          className="block text-xs font-medium text-slate-700"
        >
          Suffisso file
        </label>
        <input
          id={`${baseId}-suffix`}
          type="text"
          disabled={disabled}
          value={value.fileSuffix}
          onChange={(e) => onChange({ ...value, fileSuffix: e.target.value })}
          placeholder="_centralino"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 disabled:bg-slate-50"
        />
      </div>
    </div>
  );
}
