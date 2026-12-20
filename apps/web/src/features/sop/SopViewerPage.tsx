import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, FileText, Loader2, Trash2 } from 'lucide-react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { TombolPerluas } from '@/features/navigation';
import {
  urlKontenSop,
  useHapusBerkasSop,
  useKategoriSop,
} from '@/services/api/queries';

interface SopViewerPageProps {
  fileId: string | null;
  isSupervisor: boolean;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  onDeleted?: () => void;
}

interface ParsedSheet {
  name: string;
  rows: string[][];
}

function formatUkuran(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SopViewerPage: React.FC<SopViewerPageProps> = ({
  fileId,
  isSupervisor,
  isCollapsed,
  onToggleCollapsed,
  onDeleted,
}) => {
  const { data: categories = [], isLoading } = useKategoriSop();
  const hapusBerkas = useHapusBerkasSop();
  const [konfirmasiHapus, setKonfirmasiHapus] = useState(false);

  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [xlsxLoading, setXlsxLoading] = useState(false);
  const [xlsxError, setXlsxError] = useState<string | null>(null);

  const found = useMemo(() => {
    if (!fileId) return null;
    for (const cat of categories) {
      const file = cat.files.find((f) => f.id === fileId);
      if (file) return { category: cat, file };
    }
    return null;
  }, [categories, fileId]);

  const file = found?.file ?? null;
  const category = found?.category ?? null;

  useEffect(() => {
    if (!file || file.fileType !== 'xlsx') {
      setSheets([]);
      setActiveSheetIdx(0);
      setXlsxError(null);
      setXlsxLoading(false);
      return;
    }

    const controller = new AbortController();
    setXlsxLoading(true);
    setXlsxError(null);
    setActiveSheetIdx(0);

    fetch(urlKontenSop(file.id), {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Gagal memuat dokumen (${res.status}).`);
        const buf = await res.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const parsed: ParsedSheet[] = wb.SheetNames.map((name) => {
          const sheet = wb.Sheets[name];
          const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
            header: 1,
            defval: '',
            blankrows: false,
          });
          const rows = aoa.map((row) =>
            (Array.isArray(row) ? row : []).map((cell) =>
              cell === null || cell === undefined ? '' : String(cell),
            ),
          );
          return { name, rows };
        });
        setSheets(parsed);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setXlsxError(err instanceof Error ? err.message : 'Gagal membaca berkas Excel.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setXlsxLoading(false);
      });

    return () => controller.abort();
  }, [file]);

  if (isLoading && !file) {
    return (
      <main className="flex-1 flex items-center justify-center gap-2 text-xs text-[var(--muted)] bg-[var(--bg-main)]">
        <Loader2 size={14} className="animate-spin" />
        <span>Memuat dokumen SOP…</span>
      </main>
    );
  }

  if (!file || !category) {
    return (
      <main className="flex-1 flex flex-col h-screen bg-[var(--bg-main)]">
        {isCollapsed && (
          <div className="px-6 py-3 border-b border-[var(--border)] flex items-center gap-2">
            <TombolPerluas onKlik={onToggleCollapsed} />
            <span className="text-xs font-medium text-[var(--muted)]">SOP</span>
          </div>
        )}
        <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center px-6">
          <FileText size={28} className="text-[var(--muted)]" />
          <p className="text-sm font-medium text-[var(--primary)]">
            Pilih dokumen SOP di bilah samping
          </p>
          <p className="text-xs text-[var(--muted)]">
            Dokumen PDF dan Excel ditampilkan dalam mode baca saja.
          </p>
        </div>
      </main>
    );
  }

  const isPdf = file.fileType === 'pdf';
  const contentUrl = urlKontenSop(file.id);
  const currentSheet = sheets[activeSheetIdx] ?? null;
  const maxCols = currentSheet
    ? currentSheet.rows.reduce((max, row) => Math.max(max, row.length), 0)
    : 0;

  return (
    <main className="flex-1 flex flex-col h-screen min-w-0 bg-[var(--bg-main)]">
      <header className="px-6 py-3 border-b border-[var(--border)] flex items-center justify-between gap-4 flex-shrink-0 bg-[var(--bg-main)]">
        <div className="min-w-0 flex flex-col gap-1">
          <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
            {isCollapsed && <TombolPerluas onKlik={onToggleCollapsed} />}
            <span>SOP</span>
            <span>/</span>
            <span className="text-[var(--secondary)] font-medium truncate">{category.name}</span>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            {isPdf ? (
              <FileText size={16} className="flex-shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <FileSpreadsheet size={16} className="flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
            )}
            <h1 className="text-base font-bold text-[var(--primary)] truncate">{file.title}</h1>
            <span
              className={`flex-shrink-0 px-1.5 py-0.5 rounded-[3px] text-[10px] font-bold uppercase tracking-wide ${
                isPdf
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {isPdf ? 'PDF' : 'XLSX'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[var(--muted)] tabular-nums">
            <span>{formatUkuran(file.bytes)}</span>
            {file.uploadedBy && (
              <>
                <span>•</span>
                <span>Diunggah oleh {file.uploadedBy}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <a
            href={contentUrl}
            download={file.fileName}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[5px] border border-[var(--border)] bg-[var(--bg-sidebar)] text-[var(--primary)] hover:bg-[var(--bg-hover)] pressable"
          >
            <Download size={13} />
            <span>Unduh</span>
          </a>

          {isSupervisor && (
            <button
              type="button"
              disabled={hapusBerkas.isPending}
              onClick={() => setKonfirmasiHapus(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[5px] border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 cursor-pointer pressable disabled:opacity-50"
            >
              <Trash2 size={13} />
              <span>Hapus</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {isPdf ? (
          <iframe
            key={file.id}
            src={contentUrl}
            title={file.title}
            className="w-full h-full border-0 bg-white"
          />
        ) : xlsxLoading ? (
          <div className="flex-1 flex items-center justify-center gap-2 text-xs text-[var(--muted)]">
            <Loader2 size={14} className="animate-spin" />
            <span>Memuat lembar Excel…</span>
          </div>
        ) : xlsxError ? (
          <div className="flex-1 flex items-center justify-center px-6 text-xs text-red-600 dark:text-red-400">
            {xlsxError}
          </div>
        ) : sheets.length === 0 ? (
          <div className="flex-1 flex items-center justify-center px-6 text-xs text-[var(--muted)]">
            Berkas Excel tidak memiliki lembar kerja.
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col">
            {sheets.length > 1 && (
              <div className="px-6 pt-2 flex items-center gap-1 border-b border-[var(--border)] overflow-x-auto flex-shrink-0 bg-[var(--bg-sidebar)]">
                {sheets.map((sheet, idx) => (
                  <button
                    key={sheet.name}
                    type="button"
                    onClick={() => setActiveSheetIdx(idx)}
                    className={`px-3 py-1.5 text-xs rounded-t-[4px] border-b-2 cursor-pointer whitespace-nowrap transition-colors ${
                      idx === activeSheetIdx
                        ? 'border-[#2383e2] font-semibold text-[var(--primary)] bg-[var(--bg-main)]'
                        : 'border-transparent text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {sheet.name}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-auto p-6 select-text">
              {!currentSheet || currentSheet.rows.length === 0 || maxCols === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--muted)]">
                  Lembar &ldquo;{currentSheet?.name}&rdquo; kosong.
                </div>
              ) : (
                <div className="inline-block min-w-full align-middle rounded-[6px] border border-[var(--border)] overflow-hidden">
                  <table className="min-w-full border-collapse text-xs tabular-nums">
                    <thead className="bg-[var(--bg-sidebar)]">
                      <tr>
                        {Array.from({ length: maxCols }, (_, colIdx) => (
                          <th
                            key={colIdx}
                            className="px-3 py-2 text-left font-semibold text-[var(--primary)] border-b border-r last:border-r-0 border-[var(--border)] whitespace-pre-wrap"
                          >
                            {currentSheet.rows[0]?.[colIdx] ?? ''}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)] bg-[var(--bg-main)]">
                      {currentSheet.rows.slice(1).map((row, rowIdx) => (
                        <tr key={rowIdx} className="hover:bg-[var(--bg-hover)]/50">
                          {Array.from({ length: maxCols }, (_, colIdx) => (
                            <td
                              key={colIdx}
                              className="px-3 py-1.5 text-[var(--secondary)] border-r last:border-r-0 border-[var(--border)] whitespace-pre-wrap align-top"
                            >
                              {row[colIdx] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={konfirmasiHapus}
        title={`Hapus Dokumen SOP "${file.title}"?`}
        message={`Dokumen SOP "${file.title}" akan dihapus permanen dan tidak dapat dipulihkan.`}
        confirmLabel="Hapus"
        accent="#dc2626"
        onClose={() => setKonfirmasiHapus(false)}
        onConfirm={() => {
          setKonfirmasiHapus(false);
          hapusBerkas.mutate(file.id, {
            onSuccess: () => onDeleted?.(),
          });
        }}
      />
    </main>
  );
};
