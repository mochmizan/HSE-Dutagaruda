import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { PrintCustomizationBar } from '@/components/ui';
import { usePrintHeaderImages } from '@/lib/printHeaderConfig';
import { formatIndonesianDate } from '@/lib/dates';
import { PENANDATANGAN_DEFAULT } from '@/lib/penandatanganDefault';
import {
  PROCEDURAL_PRINT_CSS,
  renderPatrolChecklistSheet,
  renderPatrolReportSheets,
  type PatrolChecklistPrintPayload,
  type PatrolReportPrintPayload,
} from '@/lib/proceduralPrintTemplates';
import { useKonteksLokasi } from '@/features/konteksLokasi';
import {
  petakanTemuanPatroli,
  useChecklistPatroli,
  useLaporanPatroli,
} from '@/services/api/queries';
import {
  PATROL_CHECKLIST_DOC_NO,
  PATROL_CHECKLIST_QUESTIONS,
  mergeChecklistItems,
} from './patrolChecklistItems';

type PatrolPrintMode = 'foto' | 'checklist';

interface PatrolPrintPreviewProps {
  variant?: 'keamanan' | 'kebersihan';
  bulan?: string;
  modeAwal?: PatrolPrintMode;
  autoPrint?: boolean;
  onKembali: () => void;
}

function bulanBerjalan(): string {
  return format(new Date(), 'yyyy-MM');
}

export const PatrolPrintPreview: React.FC<PatrolPrintPreviewProps> = ({
  variant = 'keamanan',
  bulan,
  modeAwal = 'foto',
  autoPrint,
  onKembali,
}) => {
  const isKebersihan = variant === 'kebersihan';
  const defaultTitle = isKebersihan
    ? 'LAPORAN KEGIATAN SAFETY PATROL KEBERSIHAN'
    : 'LAPORAN KEGIATAN SAFETY PATROL KEAMANAN';
  const period = /^\d{4}-\d{2}$/.test(bulan ?? '') ? (bulan as string) : bulanBerjalan();
  const lokasi = useKonteksLokasi();
  const laporanQuery = useLaporanPatroli();
  const checklistQuery = useChecklistPatroli(lokasi.siteId, variant, period);

  const [mode, setMode] = useState<PatrolPrintMode>(modeAwal);
  const { config: headerLogos, setConfig: setHeaderLogos } = usePrintHeaderImages();

  const [judulDokumen, setJudulDokumen] = useState(defaultTitle);
  const [headerLokasi, setHeaderLokasi] = useState('');
  const [headerTanggal, setHeaderTanggal] = useState('');

  const [docNo, setDocNo] = useState(PATROL_CHECKLIST_DOC_NO);
  const [effectiveDate, setEffectiveDate] = useState('');
  const [revision, setRevision] = useState('');
  const [inspectorOverride, setInspectorOverride] = useState('');

  const [dibuatHeader, setDibuatHeader] = useState('Dibuat Oleh :');
  const [dibuatNama, setDibuatNama] = useState<string>(PENANDATANGAN_DEFAULT.petugas.nama);
  const [dibuatJabatan, setDibuatJabatan] = useState<string>(PENANDATANGAN_DEFAULT.petugas.jabatan);
  const [diketahuiHeader, setDiketahuiHeader] = useState('Diketahui Oleh :');
  const [diketahuiNama, setDiketahuiNama] = useState('');
  const [diketahuiJabatan, setDiketahuiJabatan] = useState('');
  const [disetujuiHeader, setDisetujuiHeader] = useState('Disetujui Oleh :');
  const [disetujuiNama, setDisetujuiNama] = useState<string>(PENANDATANGAN_DEFAULT.pengesah.nama);
  const [disetujuiJabatan, setDisetujuiJabatan] = useState<string>(PENANDATANGAN_DEFAULT.pengesah.jabatan);

  const savedChecklist = checklistQuery.data;

  useEffect(() => {
    if (!savedChecklist) return;
    setDocNo(savedChecklist.docNo || PATROL_CHECKLIST_DOC_NO);
    setEffectiveDate(savedChecklist.effectiveDate ?? '');
    setRevision(savedChecklist.revision ?? '');
  }, [savedChecklist?.id, savedChecklist?.updatedAt]);

  const laporanSite = useMemo(
    () => (laporanQuery.data ?? []).filter((l) => l.siteId === lokasi.siteId),
    [laporanQuery.data, lokasi.siteId],
  );
  const findings = useMemo(
    () =>
      petakanTemuanPatroli(laporanSite).filter((f) =>
        isKebersihan
          ? f.locationNote.startsWith('[KEBERSIHAN]')
          : !f.locationNote.startsWith('[KEBERSIHAN]'),
      ),
    [laporanSite, isKebersihan],
  );

  const umpanBulan = useMemo(
    () =>
      findings
        .filter((f) => f.tanggal.startsWith(period))
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    [findings, period],
  );

  const monthDate = useMemo(() => {
    const [y, m] = period.split('-').map(Number);
    return new Date(y, m - 1, 1);
  }, [period]);
  const labelBulan = format(monthDate, 'MMMM yyyy', { locale: idLocale });

  const tanggalPatrolDefault = useMemo(() => {
    const terbaru = umpanBulan.at(-1)?.tanggal;
    return terbaru ? formatIndonesianDate(terbaru) : labelBulan;
  }, [umpanBulan, labelBulan]);

  const tanggalChecklistDefault = useMemo(() => {
    if (savedChecklist?.inspectionDate) {
      return formatIndonesianDate(savedChecklist.inspectionDate);
    }
    return tanggalPatrolDefault;
  }, [savedChecklist?.inspectionDate, tanggalPatrolDefault]);

  const inspectorDefault =
    savedChecklist?.inspectorName?.trim() || PENANDATANGAN_DEFAULT.petugas.nama;

  const fotoPayload: PatrolReportPrintPayload = useMemo(() => {
    const namaSite = (headerLokasi.trim() || lokasi.siteName || 'KANTOR PUSAT').toUpperCase();
    return {
      headerLogos,
      documentTitle: judulDokumen.trim() || defaultTitle,
      siteName: namaSite,
      patrolDate: headerTanggal.trim() || tanggalPatrolDefault,
      findings: umpanBulan.map((f, idx) => ({
        no: idx + 1,
        src: f.photoUrl || null,
        caption: f.caption,
        orientation: f.orientation,
      })),
      signatures: {
        dibuatHeader,
        dibuatNama,
        dibuatJabatan,
        diketahuiHeader,
        diketahuiNama,
        diketahuiJabatan,
        disetujuiHeader,
        disetujuiNama,
        disetujuiJabatan,
      },
    };
  }, [
    headerLogos,
    judulDokumen,
    defaultTitle,
    headerLokasi,
    lokasi.siteName,
    headerTanggal,
    tanggalPatrolDefault,
    umpanBulan,
    dibuatHeader,
    dibuatNama,
    dibuatJabatan,
    diketahuiHeader,
    diketahuiNama,
    diketahuiJabatan,
    disetujuiHeader,
    disetujuiNama,
    disetujuiJabatan,
  ]);

  const checklistPayload: PatrolChecklistPrintPayload = useMemo(() => {
    const merged = mergeChecklistItems(savedChecklist?.items);
    const byNo = new Map(merged.map((item) => [item.no, item]));
    return {
      headerLogos,
      docNo: docNo.trim() || PATROL_CHECKLIST_DOC_NO,
      effectiveDate: effectiveDate.trim(),
      revision: revision.trim(),
      siteName: headerLokasi.trim() || lokasi.siteName || 'Kantor Pusat',
      inspectionDateText: headerTanggal.trim() || tanggalChecklistDefault,
      inspectorName: inspectorOverride.trim() || inspectorDefault,
      items: PATROL_CHECKLIST_QUESTIONS.map((q) => {
        const entry = byNo.get(q.no);
        return {
          no: q.no,
          group: q.group,
          question: q.text,
          answer: entry?.answer ?? 'NA',
          comment: entry?.comment ?? '',
        };
      }),
      kesimpulan: savedChecklist?.kesimpulan ?? '',
      rekomendasi: savedChecklist?.rekomendasi ?? '',
    };
  }, [
    headerLogos,
    docNo,
    effectiveDate,
    revision,
    headerLokasi,
    lokasi.siteName,
    headerTanggal,
    tanggalChecklistDefault,
    inspectorOverride,
    inspectorDefault,
    savedChecklist,
  ]);

  const sheetsHtml = useMemo(
    () =>
      mode === 'checklist'
        ? renderPatrolChecklistSheet(checklistPayload)
        : renderPatrolReportSheets(fotoPayload),
    [mode, checklistPayload, fotoPayload],
  );
  const memuat = mode === 'checklist' ? checklistQuery.isPending : laporanQuery.isPending;

  useEffect(() => {
    if (!autoPrint || memuat) return;
    const t = window.setTimeout(() => {
      window.print();
    }, 350);
    return () => window.clearTimeout(t);
  }, [autoPrint, memuat]);

  const resetDefaults = () => {
    setJudulDokumen(defaultTitle);
    setHeaderLokasi('');
    setHeaderTanggal('');
    setDocNo(savedChecklist?.docNo || PATROL_CHECKLIST_DOC_NO);
    setEffectiveDate(savedChecklist?.effectiveDate ?? '');
    setRevision(savedChecklist?.revision ?? '');
    setInspectorOverride('');
    setDibuatHeader('Dibuat Oleh :');
    setDibuatNama(PENANDATANGAN_DEFAULT.petugas.nama);
    setDibuatJabatan(PENANDATANGAN_DEFAULT.petugas.jabatan);
    setDiketahuiHeader('Diketahui Oleh :');
    setDiketahuiNama('');
    setDiketahuiJabatan('');
    setDisetujuiHeader('Disetujui Oleh :');
    setDisetujuiNama(PENANDATANGAN_DEFAULT.pengesah.nama);
    setDisetujuiJabatan(PENANDATANGAN_DEFAULT.pengesah.jabatan);
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen overflow-y-auto bg-[#fafafa] print:bg-white text-neutral-900 px-6 py-4 print:p-0 font-sans select-none">
      <style>{`@page { size: A4 portrait; margin: 0; }\n${PROCEDURAL_PRINT_CSS}`}</style>

      <PrintCustomizationBar
        backLabel={
          isKebersihan
            ? '← Kembali ke Safety Patrol Kebersihan'
            : '← Kembali ke Safety Patrol Keamanan'
        }
        onKembali={onKembali}
        title={
          mode === 'checklist'
            ? isKebersihan
              ? 'Pratinjau Cetak Checklist Inspeksi Kebersihan'
              : 'Pratinjau Cetak Checklist Inspeksi Keamanan'
            : isKebersihan
              ? 'Pratinjau Cetak Safety Patrol Kebersihan'
              : 'Pratinjau Cetak Safety Patrol Keamanan'
        }
        subtitle={
          mode === 'checklist'
            ? `${lokasi.siteName} · Periode ${period} · ${PATROL_CHECKLIST_DOC_NO}`
            : `${lokasi.siteName} · Periode ${period} (${umpanBulan.length} foto temuan)`
        }
        memuat={memuat}
        onPrint={() => window.print()}
        onResetDefaults={resetDefaults}
        onClearSigners={
          mode === 'foto'
            ? () => {
                setDibuatNama('');
                setDiketahuiNama('');
                setDisetujuiNama('');
              }
            : undefined
        }
        modeSelector={
          <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-[6px] border border-neutral-200 text-xs">
            <button
              type="button"
              onClick={() => setMode('foto')}
              className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer pressable ${
                mode === 'foto'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Dokumentasi Foto
            </button>
            <button
              type="button"
              onClick={() => setMode('checklist')}
              className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer pressable ${
                mode === 'checklist'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Checklist Inspeksi
            </button>
          </div>
        }
        headerImageConfig={headerLogos}
        onHeaderImageChange={setHeaderLogos}
        headerFields={
          mode === 'checklist'
            ? [
                {
                  key: 'docNo',
                  label: 'No. Dokumen',
                  value: docNo,
                  onChange: setDocNo,
                  placeholder: PATROL_CHECKLIST_DOC_NO,
                },
                {
                  key: 'effectiveDate',
                  label: 'Tanggal Efektif',
                  value: effectiveDate,
                  onChange: setEffectiveDate,
                  placeholder: 'Kosongkan jika belum ditentukan',
                },
                {
                  key: 'revision',
                  label: 'Revisi',
                  value: revision,
                  onChange: setRevision,
                  placeholder: 'Kosongkan jika belum ditentukan',
                },
                {
                  key: 'lokasi',
                  label: 'Lokasi / Site',
                  value: headerLokasi,
                  onChange: setHeaderLokasi,
                  placeholder: lokasi.siteName || 'Kantor Pusat',
                },
                {
                  key: 'tanggal',
                  label: 'Tanggal Inspeksi',
                  value: headerTanggal,
                  onChange: setHeaderTanggal,
                  placeholder: tanggalChecklistDefault,
                },
                {
                  key: 'inspektor',
                  label: 'Nama Inspektor',
                  value: inspectorOverride,
                  onChange: setInspectorOverride,
                  placeholder: inspectorDefault,
                },
              ]
            : [
                {
                  key: 'judul',
                  label: 'Judul Dokumen',
                  value: judulDokumen,
                  onChange: setJudulDokumen,
                },
                {
                  key: 'lokasi',
                  label: 'Lokasi / Site',
                  value: headerLokasi,
                  onChange: setHeaderLokasi,
                  placeholder: lokasi.siteName || 'KANTOR PUSAT',
                },
                {
                  key: 'tanggal',
                  label: 'Tanggal Patrol',
                  value: headerTanggal,
                  onChange: setHeaderTanggal,
                  placeholder: tanggalPatrolDefault,
                },
              ]
        }
        signerFields={
          mode === 'foto'
            ? [
                {
                  id: 'dibuat',
                  headerLabel: dibuatHeader,
                  onHeaderLabelChange: setDibuatHeader,
                  nama: dibuatNama,
                  onNamaChange: setDibuatNama,
                  jabatan: dibuatJabatan,
                  onJabatanChange: setDibuatJabatan,
                },
                {
                  id: 'diketahui',
                  headerLabel: diketahuiHeader,
                  onHeaderLabelChange: setDiketahuiHeader,
                  nama: diketahuiNama,
                  onNamaChange: setDiketahuiNama,
                  jabatan: diketahuiJabatan,
                  onJabatanChange: setDiketahuiJabatan,
                },
                {
                  id: 'disetujui',
                  headerLabel: disetujuiHeader,
                  onHeaderLabelChange: setDisetujuiHeader,
                  nama: disetujuiNama,
                  onNamaChange: setDisetujuiNama,
                  jabatan: disetujuiJabatan,
                  onJabatanChange: setDisetujuiJabatan,
                },
              ]
            : []
        }
      />

      {memuat ? (
        <p className="no-print text-xs text-neutral-600 tabular-nums text-center py-8">
          Memuat data Safety Patrol…
        </p>
      ) : (
        <div className="procedural-print-canvas">
          <div dangerouslySetInnerHTML={{ __html: sheetsHtml }} />
          <div id="pdf-ready" data-status="ready"></div>
        </div>
      )}
    </div>
  );
};
