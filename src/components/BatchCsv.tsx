import { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import Papa from 'papaparse';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileAudio,
  FileSpreadsheet,
  Info,
  Loader2,
  Play,
  Square,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { createSimulatedVoiceTrack, mixIvrAudio } from '../services/audioProcessor';
import { generateGeminiVoice, hasCachedGeminiVoice } from '../services/geminiTts';
import { downloadItunesPreview, searchItunesTracks } from '../services/itunes';
import {
  BatchCsvRow,
  BatchLogEntry,
  DEFAULT_TTS_STYLE,
  MixingConfig,
  sanitizeCompanyFilename,
  VOICE_OPTIONS,
  VoiceName,
  WavCodec,
} from '../types/ivr';
import { MixingFields } from './MixingFields';
import { AudioPipelineModal } from './AudioPipelineModal';

interface BatchCsvProps {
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

const SAMPLE_CSV = `azienda,canzone,testo
Studio_Rossi,"Vivaldi Spring","Benvenuti in Studio Rossi. <short pause> Tutti i nostri operatori sono al momento occupati. <breath> La preghiamo di attendere in linea."
Bianchi_Impianti,"Ludovico Einaudi Nuvole Bianche","Buongiorno, avete contattato Bianchi Impianti. <short pause> Attendere in linea per parlare con l'assistenza."
Officina_Verdi,"Ambient Chillout Instrumental",""
`;

function nowTimecode(): string {
  return new Date().toTimeString().slice(0, 8);
}

export function BatchCsv({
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
}: BatchCsvProps) {
  const [csvFileName, setCsvFileName] = useState('');
  const [rows, setRows] = useState<BatchCsvRow[]>([]);
  const [parseError, setParseError] = useState('');
  const [localVoicesMap, setLocalVoicesMap] = useState<Record<string, File>>({});

  const [isRunning, setIsRunning] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [logs, setLogs] = useState<BatchLogEntry[]>([]);
  const [isZipping, setIsZipping] = useState(false);
  const [isPipelineInfoOpen, setIsPipelineInfoOpen] = useState(false);

  const stopRequestedRef = useRef(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const rowsRef = useRef<BatchCsvRow[]>(rows);
  rowsRef.current = rows;

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    return () => {
      for (const r of rowsRef.current) {
        if (r.result?.url) URL.revokeObjectURL(r.result.url);
      }
    };
  }, []);

  const appendLog = (level: BatchLogEntry['level'], message: string) => {
    setLogs((prev) => [
      ...prev,
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: nowTimecode(),
        level,
        message,
      },
    ]);
  };

  const cleanupRowUrls = (list: BatchCsvRow[]) => {
    for (const r of list) {
      if (r.result?.url) URL.revokeObjectURL(r.result.url);
    }
  };

  const handleCsvUpload = (file: File | null) => {
    if (!file) return;
    setParseError('');
    cleanupRowUrls(rows);

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim().toLowerCase(),
      complete: (results) => {
        if (results.errors.length > 0 && results.data.length === 0) {
          setParseError(`Impossibile leggere il file CSV: ${results.errors[0].message}`);
          setRows([]);
          return;
        }

        const fields = results.meta.fields ?? [];
        if (!fields.includes('azienda') || !fields.includes('canzone')) {
          setParseError(
            'Il file CSV deve contenere le colonne "azienda" e "canzone" (e opzionalmente "testo").'
          );
          setRows([]);
          return;
        }

        const parsedRows: BatchCsvRow[] = results.data
          .map((item, idx) => ({
            id: `row_${idx}_${Date.now()}`,
            rowIndex: idx + 1,
            azienda: (item.azienda ?? '').trim(),
            canzone: (item.canzone ?? '').trim(),
            testo: (item.testo ?? '').trim(),
            status: 'pending' as const,
          }))
          .filter((r) => r.azienda.length > 0 || r.canzone.length > 0);

        if (parsedRows.length === 0) {
          setParseError('Il file CSV non contiene righe valide.');
          setRows([]);
          return;
        }

        setCsvFileName(file.name);
        setRows(parsedRows);
        setLogs([]);
        appendLog('info', `Caricate ${parsedRows.length} righe da "${file.name}".`);
      },
      error: (err) => {
        setParseError(`Errore lettura CSV: ${err.message}`);
      },
    });
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'elenco.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLocalVoicesUpload = (files: FileList | null) => {
    if (!files) return;
    const nextMap: Record<string, File> = { ...localVoicesMap };
    Array.from(files).forEach((file) => {
      const base = file.name.replace(/\.[^.]+$/, '').trim().toLowerCase();
      if (base) nextMap[base] = file;
    });
    setLocalVoicesMap(nextMap);
    appendLog('info', `Disponibili ${Object.keys(nextMap).length} file voce locali.`);
  };

  const findLocalVoiceForCompany = (azienda: string): File | undefined => {
    const exact = localVoicesMap[azienda.trim().toLowerCase()];
    if (exact) return exact;
    return localVoicesMap[sanitizeCompanyFilename(azienda).toLowerCase()];
  };

  const handleRunBatch = async () => {
    if (rows.length === 0) return;

    const needsUncachedTts = rows.some(
      (r) =>
        r.testo.trim().length > 0 &&
        !hasCachedGeminiVoice({
          text: r.testo,
          voice: selectedVoice,
          style: ttsStyle,
        })
    );
    if (needsUncachedTts && !apiKey.trim()) {
      appendLog('error', 'Chiave API Gemini mancante. Configurala dal pulsante in alto a destra.');
      onOpenSettings();
      return;
    }

    stopRequestedRef.current = false;
    setIsRunning(true);
    setCurrentIndex(0);

    cleanupRowUrls(rows);
    const initialRows: BatchCsvRow[] = rows.map((r) => ({
      ...r,
      status: 'pending',
      errorMessage: undefined,
      warning: undefined,
      result: undefined,
    }));
    setRows(initialRows);
    setLogs([]);
    appendLog('info', `Avvio elaborazione batch di ${initialRows.length} messaggi...`);

    for (let i = 0; i < initialRows.length; i += 1) {
      if (stopRequestedRef.current) {
        appendLog('warning', 'Elaborazione interrotta.');
        break;
      }

      const row = initialRows[i];
      setCurrentIndex(i + 1);
      setRows((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, status: 'processing' } : item))
      );

      appendLog('info', `Elaborazione per ${row.azienda}: "${row.canzone}"...`);

      try {
        if (!row.azienda) {
          throw new Error('Nome azienda mancante nella riga CSV.');
        }
        if (!row.canzone) {
          throw new Error('Titolo brano mancante nella riga CSV.');
        }

        let voiceBytes: Uint8Array;
        let voiceExt: string;
        let voiceSource: 'gemini' | 'local' | 'simulated';
        const localVoice = findLocalVoiceForCompany(row.azienda);

        if (row.testo) {
          const isCached = hasCachedGeminiVoice({
            text: row.testo,
            voice: selectedVoice,
            style: ttsStyle,
          });
          appendLog(
            'info',
            isCached
              ? `Riutilizzo voce già generata per ${row.azienda}.`
              : `Generazione voce Gemini (${selectedVoice}) per ${row.azienda}...`
          );
          const ttsRes = await generateGeminiVoice({
            text: row.testo,
            voice: selectedVoice,
            style: ttsStyle,
            apiKey,
          });
          voiceBytes = ttsRes.bytes;
          voiceExt = ttsRes.extension;
          voiceSource = 'gemini';
        } else if (localVoice) {
          appendLog('info', `Uso file locale "${localVoice.name}" per ${row.azienda}.`);
          voiceBytes = new Uint8Array(await localVoice.arrayBuffer());
          const parts = localVoice.name.split('.');
          voiceExt = parts.length > 1 ? parts.pop()!.toLowerCase() : 'mp3';
          voiceSource = 'local';
        } else {
          appendLog(
            'info',
            `Testo e voce assenti per ${row.azienda}: simulo ${mixing.simulatedVoiceSec} s.`
          );
          const sim = await createSimulatedVoiceTrack(mixing.simulatedVoiceSec);
          voiceBytes = sim.bytes;
          voiceExt = sim.extension;
          voiceSource = 'simulated';
        }

        const tracks = await searchItunesTracks(row.canzone, 1);
        if (tracks.length === 0) {
          throw new Error(`Nessuna canzone trovata su iTunes per "${row.canzone}".`);
        }

        const track = tracks[0];
        const musicDl = await downloadItunesPreview(track.previewUrl);

        const mixRes = await mixIvrAudio({
          companyName: row.azienda,
          musicBytes: musicDl.bytes,
          musicExtension: musicDl.extension,
          voiceBytes,
          voiceExtension: voiceExt,
          codec,
          mixing,
          voiceSource,
          musicSource: 'itunes',
        });

        if (mixRes.warning) {
          appendLog('warning', `${row.azienda}: ${mixRes.warning}`);
        }
        appendLog('success', `Creato: ${mixRes.fileName}`);

        setRows((prev) =>
          prev.map((item) =>
            item.id === row.id
              ? {
                  ...item,
                  status: 'done',
                  warning: mixRes.warning,
                  result: mixRes,
                }
              : item
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Errore sconosciuto';
        appendLog('error', `${row.azienda || `Riga ${row.rowIndex}`}: ${msg}`);
        setRows((prev) =>
          prev.map((item) =>
            item.id === row.id
              ? {
                  ...item,
                  status: 'error',
                  errorMessage: msg,
                }
              : item
          )
        );
      }
    }

    appendLog('info', 'Elaborazione completata.');
    setIsRunning(false);
  };

  const handleStopBatch = () => {
    stopRequestedRef.current = true;
  };

  const handleDownloadZip = async () => {
    const completed = rows.filter((r) => r.status === 'done' && r.result);
    if (completed.length === 0) return;

    setIsZipping(true);
    try {
      const zip = new JSZip();
      for (const r of completed) {
        if (r.result) {
          zip.file(r.result.fileName, r.result.blob);
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'centralini_ivr_pronti.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsZipping(false);
    }
  };

  const completedCount = rows.filter((r) => r.status === 'done').length;
  const errorCount = rows.filter((r) => r.status === 'error').length;
  const processedCount = completedCount + errorCount;
  const progressPercent = rows.length > 0 ? Math.round((processedCount / rows.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Caricamento massivo CSV
        </h1>

        <button
          type="button"
          onClick={handleDownloadSampleCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Scarica CSV di esempio</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-4 w-4 text-sky-600 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                File elenco CSV e voci locali
              </h2>
            </div>
            {csvFileName && (
              <span className="font-mono text-xs text-slate-500 truncate max-w-[200px]">
                {csvFileName}
              </span>
            )}
          </div>

          <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition-colors hover:border-sky-500 hover:bg-sky-50/30 cursor-pointer">
            <Upload className="h-6 w-6 text-slate-400" />
            <span className="mt-2 text-sm font-medium text-slate-700">
              {csvFileName ? csvFileName : 'Carica file elenco.csv'}
            </span>
            <span className="mt-1 font-mono text-xs text-slate-500">
              azienda,canzone,testo
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={isRunning}
              onChange={(e) => {
                handleCsvUpload(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
          </label>

          {parseError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center gap-2.5 text-xs text-slate-700">
              <FileAudio className="h-4 w-4 text-slate-500 shrink-0" />
              <span className="font-medium">Voci locali opzionali</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {Object.keys(localVoicesMap).length > 0 && (
                <button
                  type="button"
                  onClick={() => setLocalVoicesMap({})}
                  disabled={isRunning}
                  aria-label="Svuota voci locali"
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {Object.keys(localVoicesMap).length > 0
                    ? `${Object.keys(localVoicesMap).length} file caricati`
                    : 'Carica file voce'}
                </span>
                <input
                  type="file"
                  multiple
                  accept=".mp3,.wav,.m4a,.ogg,audio/*"
                  className="sr-only"
                  disabled={isRunning}
                  onChange={(e) => handleLocalVoicesUpload(e.target.files)}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Parametri batch ed esecuzione
            </h2>

            <button
              type="button"
              onClick={() => setIsPipelineInfoOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-800 hover:underline cursor-pointer shrink-0"
            >
              <Info className="h-3.5 w-3.5" />
              <span>Come viene elaborato l&apos;audio</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="batch-voice-select"
                className="block text-xs font-medium text-slate-700"
              >
                Voce Gemini TTS
              </label>
              <select
                id="batch-voice-select"
                value={selectedVoice}
                disabled={isRunning}
                onChange={(e) => onVoiceChange(e.target.value as VoiceName)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({v.gender}): {v.description}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="batch-codec-select"
                className="block text-xs font-medium text-slate-700"
              >
                Codec WAV centralino
              </label>
              <select
                id="batch-codec-select"
                value={codec}
                disabled={isRunning}
                onChange={(e) => onCodecChange(e.target.value as WavCodec)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              >
                <option value="pcm_s16le">pcm_s16le: standard Asterisk, FreePBX, 3CX</option>
                <option value="pcm_alaw">pcm_alaw: G.711 A-law</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="batch-style-input"
              className="block text-xs font-medium text-slate-700"
            >
              Stile vocale
            </label>
            <input
              id="batch-style-input"
              type="text"
              value={ttsStyle}
              disabled={isRunning}
              onChange={(e) => onTtsStyleChange(e.target.value)}
              placeholder={DEFAULT_TTS_STYLE}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
            />
          </div>

          <MixingFields
            value={mixing}
            onChange={onMixingChange}
            disabled={isRunning}
          />

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {!isRunning ? (
              <button
                type="button"
                onClick={handleRunBatch}
                disabled={rows.length === 0}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Play className="h-4 w-4" />
                <span>Avvia elaborazione ({rows.length})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopBatch}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap cursor-pointer"
              >
                <Square className="h-4 w-4" />
                <span>Interrompi batch</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={completedCount === 0 || isRunning || isZipping}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isZipping ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Archive className="h-4 w-4" />
              )}
              <span>Scarica ZIP ({completedCount})</span>
            </button>
          </div>
        </div>
      </div>

      {(isRunning || processedCount > 0) && rows.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 tabular-nums">
            <span>
              {isRunning
                ? `Elaborazione riga ${currentIndex} di ${rows.length}...`
                : `Completati ${completedCount} di ${rows.length} messaggi`}
            </span>
            <span className="font-mono">{progressPercent}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full transition-all duration-200 ${
                errorCount > 0 && completedCount === 0 ? 'bg-red-600' : 'bg-sky-600'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Coda messaggi CSV
            </h2>
          </div>

          {rows.length === 0 ? (
            <div className="p-10 text-center">
              <FileSpreadsheet className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-600">
                Nessun file CSV caricato
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-4 py-2.5 font-medium tabular-nums">#</th>
                    <th className="px-4 py-2.5 font-medium">Azienda</th>
                    <th className="px-4 py-2.5 font-medium">Brano iTunes</th>
                    <th className="px-4 py-2.5 font-medium">Sorgente voce</th>
                    <th className="px-4 py-2.5 font-medium">Stato</th>
                    <th className="px-4 py-2.5 font-medium text-right">Output</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => {
                    const localMatch = findLocalVoiceForCompany(row.azienda);
                    return (
                      <tr key={row.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-2.5 font-mono text-slate-400 tabular-nums">
                          {row.rowIndex}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                          {row.azienda}
                        </td>
                        <td
                          className="px-4 py-2.5 text-slate-600 max-w-[160px] truncate"
                          title={row.canzone}
                        >
                          {row.canzone}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                          {row.testo
                            ? 'Gemini TTS'
                            : localMatch
                            ? `Locale (${localMatch.name})`
                            : `Simulata (${mixing.simulatedVoiceSec} s)`}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {row.status === 'pending' && (
                            <span className="text-slate-400">In attesa</span>
                          )}
                          {row.status === 'processing' && (
                            <span className="inline-flex items-center gap-1.5 font-medium text-sky-700">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>In corso</span>
                            </span>
                          )}
                          {row.status === 'done' && (
                            <span
                              className="inline-flex items-center gap-1.5 font-medium text-emerald-700"
                              title={row.warning}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Pronto</span>
                            </span>
                          )}
                          {row.status === 'error' && (
                            <span
                              className="inline-flex items-center gap-1.5 font-medium text-red-700"
                              title={row.errorMessage}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Errore</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {row.result ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              <audio controls src={row.result.url} className="h-7 w-36" />
                              <a
                                href={row.result.url}
                                download={row.result.fileName}
                                title={`Scarica ${row.result.fileName}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          ) : row.errorMessage ? (
                            <span
                              className="text-[11px] text-red-600 truncate max-w-[140px] inline-block"
                              title={row.errorMessage}
                            >
                              {row.errorMessage}
                            </span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-slate-100">
          <div className="border-b border-slate-800 px-4 py-3">
            <h2 className="font-display text-xs font-semibold text-slate-200">
              Log elaborazione
            </h2>
          </div>
          <div
            ref={logContainerRef}
            className="h-80 overflow-y-auto p-4 font-mono text-xs leading-relaxed space-y-1.5"
          >
            {logs.length === 0 ? (
              <p className="text-slate-500">Nessun evento registrato.</p>
            ) : (
              logs.map((entry) => {
                const colorClass =
                  entry.level === 'success'
                    ? 'text-emerald-400'
                    : entry.level === 'warning'
                    ? 'text-amber-400'
                    : entry.level === 'error'
                    ? 'text-red-400'
                    : 'text-slate-300';
                return (
                  <div key={entry.id} className="flex items-start gap-2.5">
                    <span className="text-slate-500 tabular-nums shrink-0">
                      [{entry.timestamp}]
                    </span>
                    <span className={colorClass}>{entry.message}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <AudioPipelineModal
        isOpen={isPipelineInfoOpen}
        onClose={() => setIsPipelineInfoOpen(false)}
      />
    </div>
  );
}
