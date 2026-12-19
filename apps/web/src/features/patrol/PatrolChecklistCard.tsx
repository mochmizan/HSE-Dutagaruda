import React, { useEffect, useState } from 'react';
import { Check, ClipboardCheck, Loader2, Printer, Save } from 'lucide-react';
import { format } from 'date-fns';
import { PENANDATANGAN_DEFAULT } from '@/lib/penandatanganDefault';
import {
  useChecklistPatroli,
  useSimpanChecklistPatroli,
} from '@/services/api/queries';
import {
  PATROL_CHECKLIST_DOC_NO,
  PATROL_CHECKLIST_QUESTIONS,
  createDefaultChecklistItems,
  mergeChecklistItems,
  type PatrolChecklistAnswer,
  type PatrolChecklistItemState,
} from './patrolChecklistItems';
import type { PatrolVariant } from './PatrolPage';

interface PatrolChecklistCardProps {
  siteId: string | null;
  siteName: string;
  variant: PatrolVariant;
  period: string;
  labelBulan: string;
  onCetakChecklist: () => void;
}

const GROUP_LABELS: Record<1 | 2 | 3, string> = {
  1: 'Ketersediaan APD, Rambu K3 & 5R',
  2: 'Pelatihan Tenaga Alih Daya (TAD)',
  3: 'Temuan Ketidaksesuaian Lapangan',
};

function defaultDateForPeriod(period: string): string {
  const today = new Date();
  if (format(today, 'yyyy-MM') === period) {
    return format(today, 'yyyy-MM-dd');
  }
  return `${period}-01`;
}

function answerBadgeClass(answer: PatrolChecklistAnswer): string {
  if (answer === 'YA') {
    return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (answer === 'TIDAK') {
    return 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300';
  }
  return 'border-[var(--border)] bg-[var(--bg-main)] text-[var(--muted)]';
}

export const PatrolChecklistCard: React.FC<PatrolChecklistCardProps> = ({
  siteId,
  siteName,
  variant,
  period,
  labelBulan,
  onCetakChecklist,
}) => {
  const checklistQuery = useChecklistPatroli(siteId, variant, period);
  const simpanChecklist = useSimpanChecklistPatroli();

  const [inspectionDate, setInspectionDate] = useState<string>(() => defaultDateForPeriod(period));
  const [inspectorName, setInspectorName] = useState<string>(PENANDATANGAN_DEFAULT.petugas.nama);
  const [items, setItems] = useState<PatrolChecklistItemState[]>(() => createDefaultChecklistItems());
  const [kesimpulan, setKesimpulan] = useState('');
  const [rekomendasi, setRekomendasi] = useState('');
  const [tersimpanBaru, setTersimpanBaru] = useState(false);

  const saved = checklistQuery.data;

  useEffect(() => {
    setTersimpanBaru(false);
    if (saved) {
      setInspectionDate(saved.inspectionDate ?? defaultDateForPeriod(period));
      setInspectorName(saved.inspectorName || PENANDATANGAN_DEFAULT.petugas.nama);
      setItems(mergeChecklistItems(saved.items));
      setKesimpulan(saved.kesimpulan ?? '');
      setRekomendasi(saved.rekomendasi ?? '');
    } else if (!checklistQuery.isPending) {
      setInspectionDate(defaultDateForPeriod(period));
      setInspectorName(PENANDATANGAN_DEFAULT.petugas.nama);
      setItems(createDefaultChecklistItems());
      setKesimpulan('');
      setRekomendasi('');
    }
  }, [siteId, variant, period, saved?.id, saved?.updatedAt, checklistQuery.isPending]);

  const updateItem = (
    no: number,
    patch: Partial<Pick<PatrolChecklistItemState, 'answer' | 'comment'>>,
  ) => {
    setTersimpanBaru(false);
    setItems((prev) =>
      prev.map((item) => (item.no === no ? { ...item, ...patch } : item)),
    );
  };

  const handleSimpan = () => {
    if (!siteId) {
      window.alert('Lokasi belum dipilih. Pilih lokasi dahulu.');
      return;
    }
    simpanChecklist.mutate(
      {
        siteId,
        variant,
        period,
        inspectionDate: inspectionDate || null,
        docNo: saved?.docNo || PATROL_CHECKLIST_DOC_NO,
        effectiveDate: saved?.effectiveDate ?? '',
        revision: saved?.revision ?? '',
        inspectorName: inspectorName.trim(),
        items,
        kesimpulan,
        rekomendasi,
      },
      {
        onSuccess: () => {
          setTersimpanBaru(true);
        },
      },
    );
  };

  const groups: ReadonlyArray<1 | 2 | 3> = [1, 2, 3];
  const itemByNo = new Map(items.map((item) => [item.no, item]));

  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-main)] overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 border-b border-[var(--border)] bg-[var(--bg-hover)]/40">
        <div className="flex items-center gap-2 min-w-0">
          <ClipboardCheck size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs font-bold text-[var(--primary)] truncate">
              Checklist Inspeksi Lokasi Kerja Office/Site
            </h2>
            <p className="text-[11px] text-[var(--muted)] tabular-nums truncate">
              {PATROL_CHECKLIST_DOC_NO} · {siteName || 'Pilih lokasi'} · {labelBulan}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {tersimpanBaru && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <Check size={12} />
              Tersimpan
            </span>
          )}
          <button
            type="button"
            onClick={handleSimpan}
            disabled={!siteId || simpanChecklist.isPending || checklistQuery.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[4px] bg-[#2f80ed] hover:bg-[#2b77d4] text-white shadow-2xs cursor-pointer pressable disabled:opacity-50"
          >
            {simpanChecklist.isPending ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Save size={13} />
            )}
            <span>{simpanChecklist.isPending ? 'Menyimpan…' : 'Simpan Checklist'}</span>
          </button>
          <button
            type="button"
            onClick={onCetakChecklist}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-[var(--primary)] cursor-pointer pressable"
          >
            <Printer size={13} />
            <span>Cetak Checklist</span>
          </button>
        </div>
      </div>

      {checklistQuery.isPending ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--muted)]">
          <Loader2 size={14} className="animate-spin" />
          <span>Memuat checklist inspeksi…</span>
        </div>
      ) : (
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[var(--muted)]">
                Tanggal Inspeksi
              </span>
              <input
                type="date"
                value={inspectionDate}
                onChange={(e) => {
                  setTersimpanBaru(false);
                  setInspectionDate(e.target.value);
                }}
                className="px-2.5 py-1.5 text-xs rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] text-[var(--primary)] tabular-nums focus:outline-none focus:border-[#2f80ed]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[var(--muted)]">
                Nama Inspektor
              </span>
              <input
                type="text"
                value={inspectorName}
                onChange={(e) => {
                  setTersimpanBaru(false);
                  setInspectorName(e.target.value);
                }}
                placeholder={PENANDATANGAN_DEFAULT.petugas.nama}
                className="px-2.5 py-1.5 text-xs rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2f80ed]"
              />
            </label>
          </div>

          <div className="space-y-3">
            {groups.map((group) => {
              const questions = PATROL_CHECKLIST_QUESTIONS.filter((q) => q.group === group);
              return (
                <div
                  key={group}
                  className="rounded-[6px] border border-[var(--border)] overflow-hidden"
                >
                  <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-b border-[var(--border)]">
                    {GROUP_LABELS[group]}
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    {questions.map((q) => {
                      const entry = itemByNo.get(q.no) ?? {
                        no: q.no,
                        answer: 'NA' as PatrolChecklistAnswer,
                        comment: '',
                      };
                      return (
                        <div
                          key={q.no}
                          className="grid grid-cols-1 md:grid-cols-[36px_minmax(0,1fr)_120px_minmax(180px,260px)] gap-2 md:gap-3 items-start md:items-center px-3 py-2.5"
                        >
                          <span className="text-xs font-bold text-[var(--muted)] tabular-nums">
                            {q.no}.
                          </span>
                          <p className="text-xs text-[var(--primary)] leading-relaxed">
                            {q.text}
                          </p>
                          <select
                            value={entry.answer}
                            onChange={(e) =>
                              updateItem(q.no, {
                                answer: e.target.value as PatrolChecklistAnswer,
                              })
                            }
                            aria-label={`Jawaban pertanyaan ${q.no}`}
                            className={`w-full px-2 py-1.5 text-xs font-semibold rounded-[4px] border focus:outline-none focus:border-[#2f80ed] cursor-pointer ${answerBadgeClass(entry.answer)}`}
                          >
                            <option value="YA">YA</option>
                            <option value="TIDAK">TIDAK</option>
                            <option value="NA">NA</option>
                          </select>
                          <input
                            type="text"
                            value={entry.comment}
                            onChange={(e) => updateItem(q.no, { comment: e.target.value })}
                            placeholder="Komentar…"
                            aria-label={`Komentar pertanyaan ${q.no}`}
                            className="w-full px-2.5 py-1.5 text-xs rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2f80ed]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[var(--muted)]">
                Kesimpulan
              </span>
              <textarea
                rows={4}
                value={kesimpulan}
                onChange={(e) => {
                  setTersimpanBaru(false);
                  setKesimpulan(e.target.value);
                }}
                placeholder="Tuliskan kesimpulan hasil inspeksi lokasi kerja…"
                className="w-full px-2.5 py-2 text-xs rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2f80ed] resize-y"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[var(--muted)]">
                Rekomendasi
              </span>
              <textarea
                rows={4}
                value={rekomendasi}
                onChange={(e) => {
                  setTersimpanBaru(false);
                  setRekomendasi(e.target.value);
                }}
                placeholder="Tuliskan rekomendasi tindak lanjut K3…"
                className="w-full px-2.5 py-2 text-xs rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2f80ed] resize-y"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
