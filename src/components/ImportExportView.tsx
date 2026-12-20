import React, { useRef, useState } from 'react';
import { Download, Upload, FileSpreadsheet, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { AppData, CustomerRecord } from '../types/billing';
import {
  formatPKR,
  generateCsv,
  parseCsvOrTsv,
  type ParsedImportResult,
} from '../utils/billing';
import { downloadTextFile } from '../utils/storage';

interface ImportExportViewProps {
  data: AppData;
  onImportCustomers: (records: CustomerRecord[], mode: 'merge' | 'replace') => void;
  onRestoreBackup: (backup: AppData) => void;
  onToast: (message: string) => void;
}

export function ImportExportView({
  data,
  onImportCustomers,
  onRestoreBackup,
  onToast,
}: ImportExportViewProps) {
  const csvFileRef = useRef<HTMLInputElement>(null);
  const jsonFileRef = useRef<HTMLInputElement>(null);

  const [excelSafePhone, setExcelSafePhone] = useState(true);
  const [pasteText, setPasteText] = useState('');
  const [preview, setPreview] = useState<ParsedImportResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [errorMsg, setErrorMsg] = useState('');

  const handleExportCsv = () => {
    const csv = generateCsv(data.customers, data.settings, excelSafePhone);
    const dateSlug = new Date().toISOString().slice(0, 10);
    const slug = data.settings.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'isp';
    // Prepend UTF-8 BOM so Microsoft Excel detects UTF-8 cleanly
    downloadTextFile(`${slug}-customers-${dateSlug}.csv`, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
    onToast(`Exported ${data.customers.length} rows to CSV.`);
  };

  const handleExportJson = () => {
    const dateSlug = new Date().toISOString().slice(0, 10);
    const slug = data.settings.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'isp';
    downloadTextFile(
      `${slug}-backup-${dateSlug}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
    onToast('Full JSON backup downloaded.');
  };

  const handleParseText = (raw: string) => {
    setErrorMsg('');
    if (!raw.trim()) {
      setPreview(null);
      setErrorMsg('Paste rows from Google Sheets/Excel or upload a CSV file first.');
      return;
    }
    const defaultPartner =
      data.settings.mode === 'partnership' ? data.settings.partners[0]?.name ?? '' : '';
    const result = parseCsvOrTsv(raw, defaultPartner);
    setPreview(result);
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setPasteText(content);
      handleParseText(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleJsonRestoreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as AppData;
        if (!parsed.settings || !Array.isArray(parsed.customers)) {
          setErrorMsg('Invalid backup file format.');
          return;
        }
        onRestoreBackup(parsed);
        setErrorMsg('');
      } catch {
        setErrorMsg('Could not read JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (!preview || preview.records.length === 0) return;
    onImportCustomers(preview.records, importMode);
    setPreview(null);
    setPasteText('');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          CSV · Google Sheets · Full JSON Backup
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
          Import & Export
        </h1>
      </div>

      {/* Export / Backup Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <FileSpreadsheet className="w-4 h-4 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-900">Export Customers CSV</h2>
            </div>
            <p className="text-sm text-slate-500 leading-relaxed">
              Download all {data.customers.length} rows formatted for Google Sheets or Excel, including auto-calculated Buy Cost.
            </p>
            <label className="flex items-center gap-2.5 mt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={excelSafePhone}
                onChange={(e) => setExcelSafePhone(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span className="text-xs text-slate-700">
                Keep leading <span className="font-mono">0</span> on mobile numbers in Excel (<span className="font-mono">=&quot;0309...&quot;</span>)
              </span>
            </label>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="mt-5 w-full min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download CSV
          </button>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 mb-1.5">
              Full App Backup (JSON)
            </h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              Save a complete backup of customers, settings, partner names, packages, Buy Costs, and Opening Balance. Restore anytime on another phone.
            </p>
          </div>
          <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-medium hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Save Backup
            </button>
            <button
              type="button"
              onClick={() => jsonFileRef.current?.click()}
              className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-medium hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Restore Backup
            </button>
            <input
              ref={jsonFileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleJsonRestoreChange}
            />
          </div>
        </section>
      </div>

      {/* Import from Google Sheets / CSV */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Import from Google Sheets or CSV
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a <span className="font-mono">.csv</span> file or copy-paste rows straight from your &ldquo;kashif design&rdquo; Google Sheet.
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={() => csvFileRef.current?.click()}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload CSV File
            </button>
            <input
              ref={csvFileRef}
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              className="hidden"
              onChange={handleCsvFileChange}
            />
          </div>
        </div>

        <div>
          <label htmlFor="import-paste-area" className="block text-xs font-medium text-slate-700 mb-1.5">
            Or paste CSV / Google Sheets rows here
          </label>
          <textarea
            id="import-paste-area"
            rows={5}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={`ID,Names,Package,Paid,Pending,Method,Collected By,Type,Date & Time,Numbers,Buy Cost,Note,Top-Up\n10-hz,Hamza Khan,Super-30,2500,500,Easypaisa,${data.settings.partners[0]?.name || 'Owner'},New,12/10.5pm E,03091756055,1974,Main gate,0`}
            className="w-full p-3.5 rounded-xl border border-slate-200 font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleParseText(pasteText)}
            className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
          >
            Preview Rows
          </button>
          {pasteText && (
            <button
              type="button"
              onClick={() => {
                setPasteText('');
                setPreview(null);
                setErrorMsg('');
              }}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Import Preview */}
        {preview && (
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>
                  Ready to import {preview.records.length} {preview.records.length === 1 ? 'row' : 'rows'} ({preview.detectedDelimiter === 'tab' ? 'Tab-separated' : 'CSV'})
                </span>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                    importMode === 'merge'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Merge (Add)
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                    importMode === 'replace'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Replace All
                </button>
              </div>
            </div>

            {preview.warnings.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-xs text-amber-800 space-y-1">
                {preview.warnings.map((w, idx) => (
                  <p key={idx}>{w}</p>
                ))}
              </div>
            )}

            {preview.records.length > 0 && (
              <>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <th className="py-2 px-3">ID</th>
                        <th className="py-2 px-3">Name</th>
                        <th className="py-2 px-3">Package</th>
                        <th className="py-2 px-3 text-right">Paid</th>
                        <th className="py-2 px-3 text-right">Pending</th>
                        <th className="py-2 px-3">Method</th>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-3">Phone</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.records.slice(0, 6).map((r) => (
                        <tr key={r.uid}>
                          <td className="py-2 px-3 font-mono">{r.connectionId}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">{r.name}</td>
                          <td className="py-2 px-3">{r.packageName || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                            {formatPKR(r.paid)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">
                            {formatPKR(r.pending)}
                          </td>
                          <td className="py-2 px-3">{r.method || <span className="text-slate-400">—</span>}</td>
                          <td className="py-2 px-3">{r.type}</td>
                          <td className="py-2 px-3 font-mono tabular-nums">{r.phone || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {preview.records.length > 6 && (
                  <p className="text-xs text-slate-500">
                    Showing first 6 of {preview.records.length} parsed rows.
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
                >
                  Import {preview.records.length} {preview.records.length === 1 ? 'Row' : 'Rows'} ({importMode === 'merge' ? 'Add to existing' : 'Replace all'})
                </button>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
