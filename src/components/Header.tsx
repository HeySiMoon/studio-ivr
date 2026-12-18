import { AlertCircle, CheckCircle2 } from 'lucide-react';

export type ActiveTab = 'single' | 'batch';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  hasApiKey: boolean;
  onOpenSettings: () => void;
}

export function Header({
  activeTab,
  onTabChange,
  hasApiKey,
  onOpenSettings,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 px-4 sm:flex-nowrap sm:px-6 lg:gap-8 lg:px-8">
        <div className="flex flex-col justify-center py-2.5 shrink-0">
          <span className="font-display text-lg font-bold leading-tight tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Studio IVR
          </span>
          <span className="font-mono text-[10px] font-medium leading-tight text-slate-400 tabular-nums">
            v{__APP_VERSION__}
          </span>
        </div>

        <nav
          aria-label="Modalità di lavoro"
          className="order-3 flex w-full items-stretch justify-center gap-6 border-t border-slate-100 sm:order-none sm:w-auto sm:self-stretch sm:border-t-0"
        >
          <button
            type="button"
            onClick={() => onTabChange('single')}
            className={`relative inline-flex items-center py-3 sm:py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-600 rounded-sm ${
              activeTab === 'single'
                ? 'text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Singolo messaggio
            {activeTab === 'single' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-600"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('batch')}
            className={`relative inline-flex items-center py-3 sm:py-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-600 rounded-sm ${
              activeTab === 'batch'
                ? 'text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Caricamento massivo CSV
            {activeTab === 'batch' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-600"
              />
            )}
          </button>
        </nav>

        <div className="flex items-center py-3.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 ${
              hasApiKey
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {hasApiKey ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>API key configurata</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                <span>API key mancante</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
