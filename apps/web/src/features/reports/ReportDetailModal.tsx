import React from 'react';
import {
  X,
  Calendar,
  MapPin,
  User,
  FileCheck,
  Edit3,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { InspectionReport, CATEGORY_CONFIG } from '../../types/hse';
import { useDismiss } from '@/components/ui';

interface ReportDetailModalProps {
  report: InspectionReport | null;
  onClose: () => void;
  onEdit?: (report: InspectionReport) => void;
}

const HYDRANT_LABELS: Record<string, string> = {
  boxHydrant: 'Box Hydrant',
  fireHose: 'Fire Hose',
  hoseCoupling: 'Hose Coupling',
  hoseRack: 'Hose Rack',
  nozzle: 'Nozzle',
  valvePillar: 'Valve/Pillar Hydrant',
};

const APAR_LABELS: Record<string, string> = {
  safetyPin: 'Pin Pengaman',
  corong: 'Corong Pemancar',
  segel: 'Segel Pengunci',
  tekanan: 'Tekanan Manometer',
  tabung: 'Kondisi Tabung',
  selang: 'Selang APAR',
  katupTuas: 'Katup / Tuas Pembuka',
};

function formatStatusStandar(status?: string): string {
  if (status === 'LAYAK' || status === 'BAIK' || status === 'STANDAR') return 'STANDAR';
  if (status === 'LAYAK_DENGAN_CATATAN') return 'STANDAR DENGAN CATATAN';
  return 'TIDAK STANDAR';
}

export const ReportDetailModal: React.FC<ReportDetailModalProps> = ({
  report,
  onClose,
  onEdit,
}) => {
  useDismiss(Boolean(report), onClose);

  if (!report) return null;

  const meta = CATEGORY_CONFIG[report.category];
  const dateFormatted = format(parseISO(report.date), 'EEEE, d MMMM yyyy · HH:mm', { locale: idLocale });
  const overallLabel = formatStatusStandar(report.overallStatus);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-xl bg-[var(--bg-modal)] text-[var(--primary)] rounded-[12px] shadow-[var(--shadow-popover)] overflow-hidden flex flex-col z-10 emil-modal select-none max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border)] bg-[var(--bg-modal)]">
          <div className="flex items-center gap-2 min-w-0">
            <span
              style={{
                backgroundColor: meta.bgTint,
                color: meta.colorHex,
                borderColor: meta.borderTint,
              }}
              className="px-2 py-0.5 border rounded-[5px] text-xs font-semibold flex items-center gap-1 flex-shrink-0"
            >
              <span>{meta.icon}</span>
              <span>{meta.label}</span>
            </span>

            <h3 className="text-sm font-semibold text-[var(--primary)] truncate">
              {report.assetCode} – Rekam Hasil Inspeksi
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-hover)] cursor-pointer pressable transition-colors flex-shrink-0"
          >
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2.5 p-3 tactile-well rounded-[8px]">
            <div className="flex items-center gap-1.5 text-[var(--secondary)]">
              <Calendar size={13} />
              <span className="text-[var(--primary)] font-mono tabular-nums">{dateFormatted}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--secondary)]">
              <MapPin size={13} />
              <span className="text-[var(--primary)] truncate">{report.zoneName}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--secondary)]">
              <User size={13} />
              <span className="text-[var(--primary)]">{report.inspectorName}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--secondary)]">
              <FileCheck size={13} />
              <span className="text-[var(--primary)] font-semibold">
                Status: {overallLabel}
              </span>
            </div>
          </div>

          {report.hydrantDetails && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Verifikasi 6 Komponen Hydrant
              </h4>
              <div className="grid grid-cols-2 gap-1.5 border border-[var(--border)] rounded-[4px] p-2 bg-[var(--bg-main)]">
                {Object.entries(report.hydrantDetails).map(([key, val]) => {
                  const isOk = val === 'LAYAK';
                  return (
                    <div key={key} className="flex items-center justify-between p-1 border-b border-[var(--border)] last:border-b-0">
                      <span className="text-[var(--secondary)]">
                        {HYDRANT_LABELS[key] || key}
                      </span>
                      <span className={isOk ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-red-600 dark:text-red-400'}>
                        {isOk ? 'STANDAR' : 'TIDAK STANDAR'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {report.aparDetails && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                  Verifikasi 7 Komponen APAR
                </h4>
                <span className="text-[10px] text-[var(--muted)] font-mono tabular-nums">
                  {report.aparDetails.jenis} ({report.aparDetails.ukuran}) · Kadaluarsa: {report.aparDetails.expiredDate}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 border border-[var(--border)] rounded-[4px] p-2 bg-[var(--bg-main)]">
                {Object.entries(report.aparDetails)
                  .filter(([k]) => !['jenis', 'ukuran', 'expiredDate', 'tanggalRefill', 'beratCo2Kg'].includes(k))
                  .map(([key, val]) => {
                    const isOk = val === 'BAIK';
                    return (
                      <div key={key} className="flex items-center justify-between p-1 border-b border-[var(--border)]">
                        <span className="text-[var(--secondary)]">
                          {APAR_LABELS[key] || key}
                        </span>
                        <span className={isOk ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'font-semibold text-red-600 dark:text-red-400'}>
                          {isOk ? 'STANDAR' : 'TIDAK STANDAR'}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {report.p3kDetails && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Pemeriksaan Kotak P3K (21 Item Standar)
              </h4>
              <div className="p-2 border border-[var(--border)] rounded-[4px] bg-[var(--bg-main)] space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span>Total Item Terverifikasi:</span>
                  <span className="font-mono font-semibold tabular-nums">{report.p3kDetails.itemsTotal} / 21</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span>Item Tidak Standar (Kurang):</span>
                  <span className={`font-mono font-semibold tabular-nums ${report.p3kDetails.itemsUnderStandard > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {report.p3kDetails.itemsUnderStandard} item
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span>Perlu Pengisian Ulang (Restock):</span>
                  <span className={`font-semibold ${report.p3kDetails.needsRestock ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {report.p3kDetails.needsRestock ? 'YA (Perlu Pengadaan)' : 'TIDAK (Standar)'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {report.patrolDetails && (
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Temuan Lapangan Safety Patrol
              </h4>
              <div className="p-2 border border-[var(--border)] rounded-[4px] bg-[var(--bg-main)] space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span>Catatan Lokasi Observasi:</span>
                  <span className="font-semibold">{report.patrolDetails.locationNote}</span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span>Total Temuan Tercatat:</span>
                  <span className="font-mono font-semibold tabular-nums">{report.patrolDetails.findingsCount} temuan</span>
                </div>
              </div>
            </div>
          )}

          {report.summaryNotes && (
            <div className="space-y-1">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Catatan Temuan Tambahan &amp; Tindakan Rekomendasi
              </h4>
              <div className="p-2 bg-[var(--bg-sidebar)] rounded-[4px] border border-[var(--border)] text-[var(--primary)] italic [text-wrap:pretty]">
                “{report.summaryNotes}”
              </div>
            </div>
          )}

          {report.photoUrl && (
            <div className="space-y-1">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Bukti Foto Dokumentasi Pemeriksaan
              </h4>
              <img
                src={report.photoUrl}
                alt="Bukti Foto Pemeriksaan"
                className="w-full h-36 object-cover rounded-[5px] border border-[var(--border)] image-outline"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--border)] bg-[var(--bg-sidebar)]/40">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 text-xs font-medium rounded-[6px] tactile-btn text-[var(--primary)] cursor-pointer pressable"
          >
            Tutup
          </button>
          {!report.id.startsWith('rep-') ? (
            <button
              type="button"
              onClick={() => {
                if (onEdit) {
                  onEdit(report);
                } else {
                  onClose();
                }
              }}
              title="Sunting laporan ini"
              className="h-8 flex items-center gap-1.5 px-3.5 text-xs font-semibold rounded-[6px] cursor-pointer pressable shadow-[var(--shadow-button)] bg-[#2f80ed] hover:bg-[#256fd4] text-white"
            >
              <Edit3 size={12} strokeWidth={2} />
              <span>Sunting</span>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
