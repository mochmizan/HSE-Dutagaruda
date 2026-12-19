import React, { useEffect, useMemo, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { PrintCustomizationBar } from '@/components/ui';
import { usePrintHeaderImages } from '@/lib/printHeaderConfig';
import { formatIndonesianDate } from '@/lib/dates';
import { PENANDATANGAN_DEFAULT } from '@/lib/penandatanganDefault';
import {
  PROCEDURAL_PRINT_CSS,
  renderAparCardSheet,
  renderAparMonthlySheets,
  type AparCardPrintPayload,
  type AparMonthlyExpiryRow,
  type AparMonthlyPrintPayload,
  type AparMonthlyPrintRow,
} from '@/lib/proceduralPrintTemplates';
import { formatNoList } from './kartuApar';
import { daftarCatatanStatusApar, uraiCatatanApar } from './catatanApar';
import { ambilFotoInspeksi, type OrientasiFoto } from '@/services/api/klien';
import { livePhotoUrl } from '@/services/api/liveClient';
import {
  petakanUnitApar,
  useInspeksiApar,
  useRekomendasiApar,
  useUnitApar,
} from '@/services/api/queries';
import { useKonteksLokasi } from '@/features/konteksLokasi';

export type ModeCetakApar = 'bulanan' | 'kartu';

interface AparPrintPreviewProps {
  bulan?: string;
  modeAwal?: ModeCetakApar;
  unitAwal?: string;
  tahunAwal?: string;
  autoPrint?: boolean;
  onKembali: () => void;
}

function bulanBerjalan(): string {
  return format(new Date(), 'yyyy-MM');
}

function statusTeksApar(status?: string): string {
  if (status === 'LAYAK') return 'Standar';
  if (status === 'LAYAK_DENGAN_CATATAN') return 'Standar dengan Catatan';
  if (status === 'TIDAK_LAYAK') return 'Tidak Standar';
  return 'Belum Diperiksa';
}

interface FotoRef {
  src: string;
  orientation: OrientasiFoto;
}

interface FotoSlot {
  kartu?: FotoRef;
  berat?: FotoRef;
  cek: FotoRef[];
  temuan: Array<{ id: string; src: string; caption: string; orientation: OrientasiFoto }>;
}

function useFotoSlotApar(inspeksiIds: string[]): { peta: Record<string, FotoSlot>; selesai: boolean } {
  const [peta, setPeta] = useState<Record<string, FotoSlot>>({});
  const [selesai, setSelesai] = useState(false);
  const kunci = inspeksiIds.join('|');
  useEffect(() => {
    if (inspeksiIds.length === 0) {
      setPeta({});
      setSelesai(true);
      return;
    }
    let batal = false;
    setSelesai(false);
    void (async () => {
      const hasil = await Promise.all(
        inspeksiIds.map(async (id) => {
          try {
            const res = await ambilFotoInspeksi('apar', id);
            const slot: FotoSlot = { cek: [], temuan: [] };
            for (const f of res.items) {
              const url = livePhotoUrl(f.id);
              const orientation: OrientasiFoto = f.orientation ?? 'auto';
              if (f.temuan) {
                slot.temuan.push({
                  id: f.id,
                  src: url,
                  caption: (f.caption ?? '').trim(),
                  orientation,
                });
                continue;
              }
              const caption = (f.caption ?? '').trim().toLowerCase();
              if ((caption.includes('kartu') || caption.includes('checklist')) && !slot.kartu) {
                slot.kartu = { src: url, orientation };
              } else if ((caption.includes('berat') || caption.includes('co2')) && !slot.berat) {
                slot.berat = { src: url, orientation };
              } else {
                slot.cek.push({ src: url, orientation });
              }
            }
            return [id, slot] as const;
          } catch {
            return [id, { cek: [], temuan: [] }] as const;
          }
        }),
      );
      if (!batal) {
        setPeta(Object.fromEntries(hasil));
        setSelesai(true);
      }
    })();
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci]);
  return { peta, selesai };
}

function pecahTanggalSlot(iso?: string | null): [string, string, string] {
  if (!iso) return ['', '', ''];
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return ['', '', ''];
  return [String(Number(m[3])), String(Number(m[2])), m[1].slice(2)];
}

export const AparPrintPreview: React.FC<AparPrintPreviewProps> = ({
  bulan,
  modeAwal = 'bulanan',
  unitAwal,
  tahunAwal,
  autoPrint,
  onKembali,
}) => {
  const period = /^\d{4}-\d{2}$/.test(bulan ?? '') ? (bulan as string) : bulanBerjalan();
  const [mode, setMode] = useState<ModeCetakApar>(modeAwal);
  const [tahunKartu, setTahunKartu] = useState<string>(
    () => (/^\d{4}$/.test(tahunAwal ?? '') ? (tahunAwal as string) : period.slice(0, 4)),
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string | undefined>(unitAwal);

  const { config: headerLogos, setConfig: setHeaderLogos } = usePrintHeaderImages();

  // Customizable Header
  const [judulBulanan, setJudulBulanan] = useState('Checklist Bulanan APAR');
  const [judulKartu, setJudulKartu] = useState('');
  const [headerLokasi, setHeaderLokasi] = useState('');
  const [headerPeriode, setHeaderPeriode] = useState('');
  const [headerTanggal, setHeaderTanggal] = useState('');

  // Handsign / Penandatangan (kosongkan jika tidak ingin dicetak)
  const [dibuatHeader, setDibuatHeader] = useState('Petugas Pemeriksa :');
  const [dibuatNama, setDibuatNama] = useState<string>(PENANDATANGAN_DEFAULT.petugas.nama);
  const [dibuatJabatan, setDibuatJabatan] = useState<string>(PENANDATANGAN_DEFAULT.petugas.jabatan);
  const [diketahuiHeader, setDiketahuiHeader] = useState('Diketahui Oleh :');
  const [diketahuiNama, setDiketahuiNama] = useState('');
  const [diketahuiJabatan, setDiketahuiJabatan] = useState('');
  const [disetujuiHeader, setDisetujuiHeader] = useState('Disetujui Oleh :');
  const [disetujuiNama, setDisetujuiNama] = useState<string>(PENANDATANGAN_DEFAULT.pengesah.nama);
  const [disetujuiJabatan, setDisetujuiJabatan] = useState<string>(PENANDATANGAN_DEFAULT.pengesah.jabatan);
  const [kartuPemeriksa, setKartuPemeriksa] = useState<string>(PENANDATANGAN_DEFAULT.petugas.namaRingkas);
  const [kartuParaf, setKartuParaf] = useState('');

  const lokasi = useKonteksLokasi();
  const unitQuery = useUnitApar();
  const inspeksiQuery = useInspeksiApar();
  const rekomendasiQuery = useRekomendasiApar(lokasi.siteId || undefined, period);

  const unitSite = useMemo(
    () => (unitQuery.data ?? []).filter((u) => u.siteId === lokasi.siteId),
    [unitQuery.data, lokasi.siteId],
  );
  const inspeksiSite = useMemo(() => {
    const idUnit = new Set(unitSite.map((u) => u.id));
    return (inspeksiQuery.data ?? []).filter((i) => idUnit.has(i.unitId));
  }, [inspeksiQuery.data, unitSite]);

  const units = useMemo(
    () => petakanUnitApar(unitSite, inspeksiSite, lokasi.zonaIdKeNama, period),
    [unitSite, inspeksiSite, lokasi.zonaIdKeNama, period],
  );

  const unitAktif = useMemo(() => {
    if (selectedUnitId) {
      const byIdOrKode = units.find((u) => u.id === selectedUnitId || u.kode === selectedUnitId);
      if (byIdOrKode) return byIdOrKode;
    }
    return units[0] ?? null;
  }, [units, selectedUnitId]);

  const inspeksiBulan = useMemo(
    () => inspeksiSite.filter((i) => i.period.startsWith(period)),
    [inspeksiSite, period],
  );
  const inspeksiPerUnit = useMemo(() => {
    const peta = new Map<string, (typeof inspeksiBulan)[number]>();
    for (const i of inspeksiBulan) peta.set(i.unitId, i);
    return peta;
  }, [inspeksiBulan]);

  const inspeksiIds = useMemo(() => inspeksiBulan.map((i) => i.id), [inspeksiBulan]);
  const { peta: slotFoto, selesai: fotoSelesai } = useFotoSlotApar(inspeksiIds);

  const monthDate = useMemo(() => {
    const [y, m] = period.split('-').map(Number);
    return new Date(y, m - 1, 1);
  }, [period]);
  const monthLabel = format(monthDate, 'MMMM yyyy', { locale: idLocale });

  const tanggalInspeksiDefault = useMemo(() => {
    if (inspeksiBulan.length === 0) return formatIndonesianDate(new Date());
    const hari = [
      ...new Set(
        inspeksiBulan
          .map((i) => {
            const m = i.createdAt.match(/\d{4}-\d{2}-(\d{2})/);
            return m ? Number(m[1]) : NaN;
          })
          .filter((n) => Number.isFinite(n)),
      ),
    ].sort((a, b) => a - b);
    if (hari.length === 0) return monthLabel;
    if (hari.length === 1) return `${hari[0]} ${monthLabel}`;
    return `${hari.slice(0, -1).join(', ')} dan ${hari[hari.length - 1]} ${monthLabel}`;
  }, [inspeksiBulan, monthLabel]);

  const tindakanRekomendasi = useMemo(() => {
    const baris: string[] = [];
    for (const u of units) {
      const insp = inspeksiPerUnit.get(u.id);
      if (!insp?.notes) continue;
      const rek = uraiCatatanApar(insp.notes).tindakLanjut.trim();
      if (!rek) continue;
      const entri = `- ${u.kode} (${u.zoneName}): ${rek}`;
      if (!baris.includes(entri)) baris.push(entri);
    }
    return baris.join('\n');
  }, [units, inspeksiPerUnit]);

  const rekomendasiCetak = useMemo(() => {
    const siteLevel = (rekomendasiQuery.data?.content ?? '').trim();
    if (siteLevel) return siteLevel;
    return tindakanRekomendasi;
  }, [rekomendasiQuery.data?.content, tindakanRekomendasi]);

  const rows: AparMonthlyPrintRow[] = useMemo(
    () =>
      units.map((u, idx) => {
        const insp = inspeksiPerUnit.get(u.id);
        const slot = insp ? slotFoto[insp.id] : undefined;
        const tampil = formatIndonesianDate(u.expiredDate) || u.expiredDate;
        const st = insp?.overallStatus ?? u.completedReport?.overallStatus ?? u.draftDetails?.overallStatus;
        const rawNotes = insp?.notes ?? u.completedReport?.summaryNotes ?? u.draftDetails?.notes ?? '';
        return {
          no: idx + 1,
          zoneName: u.zoneName,
          kode: u.kode.replace(/^APAR\s*/i, '').padStart(2, '0'),
          expiredDate: tampil,
          kartuSrc: slot?.kartu?.src,
          kartuOrientation: slot?.kartu?.orientation,
          beratSrc: slot?.berat?.src,
          beratOrientation: slot?.berat?.orientation,
          pengecekanSrc: slot?.cek[0]?.src,
          pengecekanOrientation: slot?.cek[0]?.orientation,
          pengecekanExtraSrc: slot?.cek[1]?.src,
          pengecekanExtraOrientation: slot?.cek[1]?.orientation,
          statusText: statusTeksApar(st),
          statusNotes: daftarCatatanStatusApar(rawNotes),
        };
      }),
    [units, inspeksiPerUnit, slotFoto],
  );

  const expiryRows: AparMonthlyExpiryRow[] = useMemo(() => {
    const grup = new Map<string, { kunci: number; no: number[] }>();
    rows.forEach((r) => {
      const key = String(r.expiredDate || '').trim();
      if (!key) return;
      const mentah = units[r.no - 1]?.expiredDate ?? '';
      const t = parseISO(mentah);
      const kunciUrut = isValid(t) ? t.getTime() : Number.POSITIVE_INFINITY;
      const g = grup.get(key) ?? { kunci: kunciUrut, no: [] };
      g.no.push(r.no);
      if (kunciUrut < g.kunci) g.kunci = kunciUrut;
      grup.set(key, g);
    });
    return [...grup.entries()]
      .sort((a, b) => a[1].kunci - b[1].kunci)
      .map(([periodeKadaluwarsa, g], idx) => ({
        no: idx < 3 ? `${idx + 1}.` : `${idx + 1}`,
        periodeKadaluwarsa,
        totalApar: g.no.length,
        noApar: formatNoList(g.no.map(String)),
      }));
  }, [rows, units]);

  const resolvedSite = headerLokasi.trim() || lokasi.siteName || 'Kantor Pusat';

  const docBulanan: AparMonthlyPrintPayload = useMemo(
    () => ({
      headerLogos,
      documentTitle: judulBulanan.trim() || 'Checklist Bulanan APAR',
      documentSubtitle: resolvedSite,
      siteName: resolvedSite,
      periodLabel: headerPeriode.trim() || `Periode : ${monthLabel}`,
      inspectionDate: headerTanggal.trim() || tanggalInspeksiDefault,
      notes: rekomendasiCetak,
      signers: {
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
      rows,
      expiryRows,
      temuan: units
        .flatMap((u) => {
          const insp = inspeksiPerUnit.get(u.id);
          const slot = insp ? slotFoto[insp.id] : undefined;
          return (slot?.temuan ?? []).map((t) => ({
            src: t.src,
            caption: t.caption,
            kode: u.kode,
            zoneName: u.zoneName,
            orientation: t.orientation,
          }));
        })
        .map((item, idx) => ({ no: idx + 1, ...item })),
    }),
    [
      headerLogos,
      judulBulanan,
      resolvedSite,
      headerPeriode,
      monthLabel,
      headerTanggal,
      tanggalInspeksiDefault,
      rekomendasiCetak,
      dibuatHeader,
      dibuatNama,
      dibuatJabatan,
      diketahuiHeader,
      diketahuiNama,
      diketahuiJabatan,
      disetujuiHeader,
      disetujuiNama,
      disetujuiJabatan,
      rows,
      expiryRows,
      units,
      inspeksiPerUnit,
      slotFoto,
    ],
  );

  const docKartu: AparCardPrintPayload | null = useMemo(() => {
    if (!unitAktif) return null;
    const rekamUnitTahun = inspeksiSite.filter(
      (i) => i.unitId === unitAktif.id && i.period.startsWith(`${tahunKartu}-`),
    );
    const perBulan = new Map<number, (typeof rekamUnitTahun)[number]>();
    for (const r of rekamUnitTahun) {
      const mIdx = Number(r.period.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) perBulan.set(mIdx, r);
    }
    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
    const months = monthLabels.map((bulanLabel, idx) => {
      const r = perBulan.get(idx);
      if (!r) {
        return { bulan: bulanLabel };
      }
      const dMatch = r.createdAt.match(/\d{4}-(\d{2})-(\d{2})/);
      const tanggal = dMatch ? `${Number(dMatch[2])}/${Number(dMatch[1])}` : `${idx + 1}/${idx + 1}`;
      return {
        bulan: bulanLabel,
        tanggal,
        safetyPin: r.safetyPin,
        corong: r.corong,
        segel: r.segel,
        tekanan: r.tekanan,
        tabung: r.tabung,
        selang: r.selang,
        katupTuas: r.katupTuas,
        namaPemeriksa: kartuPemeriksa.trim(),
        paraf: kartuParaf.trim(),
      };
    });

    const tRefill = pecahTanggalSlot(unitAktif.expiredDate);
    const exactRefill = pecahTanggalSlot(unitAktif.tanggalRefill);
    const expYear = Number(unitAktif.expiredDate.slice(0, 4));
    const refillYear =
      unitAktif.tahunPembuatan && unitAktif.tahunPembuatan >= 2000
        ? unitAktif.tahunPembuatan
        : Number.isFinite(expYear)
        ? expYear - 2
        : 2025;
    const tLast: [string, string, string] = exactRefill[0]
      ? exactRefill
      : tRefill[0]
        ? [tRefill[0], tRefill[1], String(refillYear).slice(2)]
        : ['', '', ''];

    return {
      headerLogos,
      documentTitle: judulKartu.trim() || undefined,
      tahun: tahunKartu,
      ukuran: unitAktif.ukuran || '3 kg',
      kode: unitAktif.kode.replace(/^APAR\s*/i, '').padStart(2, '0'),
      jenis: unitAktif.jenis === 'CO2' ? 'CO2' : 'Powder',
      zoneName: unitAktif.zoneName,
      siteName: resolvedSite,
      tglPengisianTerakhir: tLast,
      tglPengisianUlang: tRefill,
      months,
    };
  }, [headerLogos, unitAktif, inspeksiSite, tahunKartu, judulKartu, resolvedSite, kartuPemeriksa, kartuParaf]);

  const sheetsHtml = useMemo(() => {
    if (mode === 'kartu') {
      return docKartu ? renderAparCardSheet(docKartu) : '';
    }
    return renderAparMonthlySheets(docBulanan);
  }, [mode, docKartu, docBulanan]);

  const memuat =
    unitQuery.isPending ||
    inspeksiQuery.isPending ||
    (Boolean(lokasi.siteId) && rekomendasiQuery.isPending) ||
    !fotoSelesai;

  useEffect(() => {
    if (!autoPrint || memuat) return;
    const t = window.setTimeout(() => {
      window.print();
    }, 350);
    return () => window.clearTimeout(t);
  }, [autoPrint, memuat]);

  const resetDefaults = () => {
    setJudulBulanan('Checklist Bulanan APAR');
    setJudulKartu('');
    setHeaderLokasi('');
    setHeaderPeriode('');
    setHeaderTanggal('');
    setDibuatHeader('Petugas Pemeriksa :');
    setDibuatNama(PENANDATANGAN_DEFAULT.petugas.nama);
    setDibuatJabatan(PENANDATANGAN_DEFAULT.petugas.jabatan);
    setDiketahuiHeader('Diketahui Oleh :');
    setDiketahuiNama('');
    setDiketahuiJabatan('');
    setDisetujuiHeader('Disetujui Oleh :');
    setDisetujuiNama(PENANDATANGAN_DEFAULT.pengesah.nama);
    setDisetujuiJabatan(PENANDATANGAN_DEFAULT.pengesah.jabatan);
    setKartuPemeriksa(PENANDATANGAN_DEFAULT.petugas.namaRingkas);
    setKartuParaf('');
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen overflow-y-auto bg-[#fafafa] print:bg-white text-neutral-900 px-6 py-4 print:p-0 font-sans select-none">
      <style>{`@page { size: A4 portrait; margin: 0; }\n${PROCEDURAL_PRINT_CSS}`}</style>

      <PrintCustomizationBar
        backLabel="← Kembali ke Halaman APAR"
        onKembali={onKembali}
        title={mode === 'bulanan' ? 'Pratinjau Cetak Checklist Bulanan APAR' : 'Pratinjau Cetak Kartu Tahunan APAR'}
        subtitle={`${lokasi.siteName} · ${mode === 'bulanan' ? `Periode ${period}` : `Tahun ${tahunKartu}`}`}
        memuat={memuat}
        onPrint={() => window.print()}
        onResetDefaults={resetDefaults}
        onClearSigners={
          mode === 'bulanan'
            ? () => {
                setDibuatNama('');
                setDiketahuiNama('');
                setDisetujuiNama('');
              }
            : () => {
                setKartuPemeriksa('');
                setKartuParaf('');
              }
        }
        modeSelector={
          <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-[6px] border border-neutral-200 text-xs">
            <button
              type="button"
              onClick={() => setMode('bulanan')}
              className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer pressable ${
                mode === 'bulanan' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              1. Checklist Bulanan (Portrait)
            </button>
            <button
              type="button"
              onClick={() => setMode('kartu')}
              className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer pressable ${
                mode === 'kartu' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              2. Kartu Tahunan Unit (Hang-Tag)
            </button>
          </div>
        }
        extraControls={
          mode === 'kartu' && units.length > 0 ? (
            <div className="flex items-center gap-2 text-xs">
              <label className="font-semibold text-neutral-600">Unit:</label>
              <select
                value={unitAktif?.id ?? ''}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                className="px-2.5 py-1 rounded-[5px] border border-neutral-200 bg-white text-neutral-900 font-semibold tabular-nums"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.kode} ({u.zoneName})
                  </option>
                ))}
              </select>
              <label className="font-semibold text-neutral-600">Tahun:</label>
              <select
                value={tahunKartu}
                onChange={(e) => setTahunKartu(e.target.value)}
                className="px-2.5 py-1 rounded-[5px] border border-neutral-200 bg-white text-neutral-900 font-semibold tabular-nums"
              >
                {['2025', '2026', '2027'].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          ) : undefined
        }
        headerImageConfig={headerLogos}
        onHeaderImageChange={setHeaderLogos}
        headerFields={
          mode === 'bulanan'
            ? [
                {
                  key: 'judul',
                  label: 'Judul Dokumen',
                  value: judulBulanan,
                  onChange: setJudulBulanan,
                },
                {
                  key: 'lokasi',
                  label: 'Lokasi / Subjudul',
                  value: headerLokasi,
                  onChange: setHeaderLokasi,
                  placeholder: lokasi.siteName || 'Kantor Pusat',
                },
                {
                  key: 'periode',
                  label: 'Label Periode',
                  value: headerPeriode,
                  onChange: setHeaderPeriode,
                  placeholder: `Periode : ${monthLabel}`,
                },
                {
                  key: 'tanggal',
                  label: 'Tanggal Inspeksi',
                  value: headerTanggal,
                  onChange: setHeaderTanggal,
                  placeholder: tanggalInspeksiDefault,
                },
              ]
            : [
                {
                  key: 'judulKartu',
                  label: 'Judul Kartu',
                  value: judulKartu,
                  onChange: setJudulKartu,
                  placeholder: 'CHECKLIST PEMERIKSAAN APAR',
                },
                {
                  key: 'lokasi',
                  label: 'Lokasi / Site',
                  value: headerLokasi,
                  onChange: setHeaderLokasi,
                  placeholder: lokasi.siteName || 'Kantor Pusat',
                },
              ]
        }
        signerFields={
          mode === 'bulanan'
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
        extraSignerControls={
          mode === 'kartu' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="block text-[11px] font-medium text-neutral-600">
                  Nama Pemeriksa (kosong = tidak diisi)
                </span>
                <input
                  type="text"
                  value={kartuPemeriksa}
                  onChange={(e) => setKartuPemeriksa(e.target.value)}
                  placeholder={PENANDATANGAN_DEFAULT.petugas.namaRingkas}
                  className="w-full px-2.5 py-1 text-xs rounded-[5px] border border-neutral-200 bg-white text-neutral-900"
                />
              </label>
              <label className="block space-y-1">
                <span className="block text-[11px] font-medium text-neutral-600">
                  Paraf Pemeriksa (opsional)
                </span>
                <input
                  type="text"
                  value={kartuParaf}
                  onChange={(e) => setKartuParaf(e.target.value)}
                  placeholder="Paraf"
                  className="w-full px-2.5 py-1 text-xs rounded-[5px] border border-neutral-200 bg-white text-neutral-900"
                />
              </label>
            </div>
          ) : undefined
        }
      />

      {memuat ? (
        <p className="no-print text-xs text-neutral-600 tabular-nums text-center py-8">
          Memuat data inspeksi APAR…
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
