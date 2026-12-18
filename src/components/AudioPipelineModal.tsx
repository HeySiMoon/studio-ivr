import { useEffect } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

interface AudioPipelineModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AudioPipelineModal({ isOpen, onClose }: AudioPipelineModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pipeline-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-sky-600 shrink-0" />
            <h2
              id="pipeline-modal-title"
              className="font-display text-base font-semibold text-slate-900"
            >
              Come viene elaborato l&apos;audio
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi guida elaborazione audio"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Sequenza di elaborazione
            </h3>
            <ol className="space-y-2.5 list-decimal pl-5 text-xs sm:text-sm">
              <li>
                <span className="font-semibold text-slate-900">Preparazione musica e loop:</span>{' '}
                se la traccia musicale (o l&apos;anteprima iTunes da 30 secondi) è più breve della
                durata totale calcolata, viene ripetuta automaticamente in loop senza interruzioni.
                Sia la musica sia la voce passano attraverso un filtro passa-alto a 80 Hz per
                rimuovere i bassi profondi che possono distorcere sugli altoparlanti telefonici.
              </li>
              <li>
                <span className="font-semibold text-slate-900">Intro e salita graduale:</span>{' '}
                la musica parte dal silenzio e sale con una curva morbida per la durata del
                fade-in, raggiungendo il livello massimo poco prima dell&apos;ingresso della voce. Se
                il fade-in impostato supera l&apos;intro, viene limitato automaticamente alla durata
                dell&apos;intro stesso.
              </li>
              <li>
                <span className="font-semibold text-slate-900">Ducking progressivo e voce:</span>{' '}
                negli ultimi 0,35 secondi prima che inizi la voce, il volume della musica si
                abbassa gradualmente fino al livello di sottofondo impostato. La traccia vocale
                viene equilibrata nei picchi con un compressore leggero e allineata esattamente al
                termine dell&apos;intro.
              </li>
              <li>
                <span className="font-semibold text-slate-900">Chiusura ed esportazione:</span>{' '}
                al termine della voce, la musica sfuma dolcemente fino a zero direttamente dal
                livello di sottofondo, senza sbalzi improvvisi di volume. Il mix finale attraversa
                un limiter anti-clipping e viene convertito in WAV mono a 8000 Hz.
              </li>
            </ol>
          </section>

          <section className="space-y-3 border-t border-slate-100 pt-5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Cosa fa ogni configurazione
            </h3>
            <dl className="grid grid-cols-1 gap-3 text-xs sm:text-sm">
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="font-semibold text-slate-900">Codec audio centralino</dt>
                <dd className="mt-0.5 text-slate-600">
                  Sceglie la codifica del file WAV mono a 8000 Hz: <span className="font-mono text-slate-800">pcm_s16le</span>{' '}
                  (16 bit lineare, compatibile con Asterisk, FreePBX e 3CX) oppure{' '}
                  <span className="font-mono text-slate-800">pcm_alaw</span> (G.711 A-law per
                  centralini telefonici europei).
                </dd>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="font-semibold text-slate-900">Intro musica (sec)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Secondi di sola musica prima che inizi il parlato. Con 2 secondi la linea ha il
                  tempo di stabilizzarsi e l&apos;ascoltatore entra nel messaggio in modo naturale.
                </dd>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="font-semibold text-slate-900">Fade-in intro (sec)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Durata della dissolvenza in ingresso all&apos;avvio della musica. Impostandolo a
                  1,4 s su un&apos;intro di 2 s, la musica sale dolcemente e resta al picco per
                  circa 0,6 s prima della voce.
                </dd>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="font-semibold text-slate-900">Volume musica base (dB)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Regola il livello generale del brano scelto prima del ducking (da -24 dB a +6 dB).
                  Utile per abbassare brani moderni registrati molto alti o alzare tracce più
                  delicate.
                </dd>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="font-semibold text-slate-900">Volume sotto la voce (dB)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Attenuazione applicata alla musica mentre parla la voce (relativa al volume base).
                  Il valore predefinito di -16 dB mantiene il parlato sempre nitido.
                </dd>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="font-semibold text-slate-900">Dissolvenza finale (sec)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Durata della chiusura musicale dopo l&apos;ultima parola del messaggio, sfumata
                  con curva morbida fino al silenzio completo.
                </dd>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="font-semibold text-slate-900">Silenzio se manca la voce (sec)</dt>
                <dd className="mt-0.5 text-slate-600">
                  Durata della traccia muta generata automaticamente quando non inserisci testo TTS
                  e non carichi alcun file vocale locale (utile per test o sola musica di attesa).
                </dd>
              </div>

              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <dt className="font-semibold text-slate-900">Suffisso file</dt>
                <dd className="mt-0.5 text-slate-600">
                  Testo aggiunto automaticamente dopo il nome dell&apos;azienda nel file WAV finale
                  (esempio: <span className="font-mono text-slate-800">Studio_Rossi_centralino.wav</span>).
                </dd>
              </div>
            </dl>
          </section>
        </div>

        <div className="flex justify-end border-t border-slate-100 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}
