import React from 'react';
import type {
  AparComponentStatus,
  AparUnitItem,
  OverallStatus,
} from '../../types/hse';
import type { ApiInspeksiApar } from '@/services/api/klien';
import type { FotoTampil, OrientasiFoto } from '@/services/api/queries';
import type { KunciKomponenApar, NilaiKomponenApar } from './komponenApar';
import { AparInspectionPhotos } from './AparInspectionPhotos';
import { AparComponentChecklist } from './AparComponentChecklist';
import {
  InspectionOutcomeField,
  InspectionModalFooter,
  type CakupanHapus,
} from '@/features/inspeksi';

interface AparInspectionBodyProps {
  foto: FotoTampil[];
  temuanFoto?: FotoTampil[];
  mengunggah: boolean;
  terbit: boolean;
  komponen: NilaiKomponenApar;
  catatanKomponen: Record<string, string>;
  catatanGabung: string;
  overallStatus: OverallStatus;
  isOverridden: boolean;
  notes: string;
  tindakLanjut: string;
  powder: boolean;
  kode: string;
  inspeksi: ApiInspeksiApar | null;
  menghapusBulan: boolean;
  menghapusUnit: boolean;
  menerbitkan: boolean;
  membatalkanTerbit: boolean;
  idRekam: string | null;
  onUnggahFoto: (
    file: File,
    caption: string,
    nilai?: AparUnitItem['draftDetails'],
    temuan?: boolean,
  ) => void;
  onHapusFoto: (fotoId: string) => void;
  onUbahCaptionFoto?: (fotoId: string, caption: string) => void;
  onUbahOrientasiFoto?: (fotoId: string, orientation: OrientasiFoto) => void;
  onUbahStatus: (key: KunciKomponenApar, value: AparComponentStatus) => void;
  onUbahCatatan: (key: KunciKomponenApar, value: string) => void;
  onUbahOverallStatus: (value: OverallStatus) => void;
  onUbahNotes: (value: string) => void;
  onUbahTindakLanjut: (value: string) => void;
  onBatalkanTerbit: () => void;
  onMintaKonfirmasi: (cakupan: CakupanHapus) => void;
  onHapusUnit?: () => void;
  onHapusBulan?: () => void;
}

/** Isi form modal inspeksi APAR: bukti foto → 7 komponen → status → kontrol. */
export const AparInspectionBody: React.FC<AparInspectionBodyProps> = ({
  foto,
  temuanFoto,
  mengunggah,
  terbit,
  komponen,
  catatanKomponen,
  catatanGabung,
  overallStatus,
  isOverridden,
  notes,
  tindakLanjut,
  powder,
  kode,
  inspeksi,
  menghapusBulan,
  menghapusUnit,
  menerbitkan,
  membatalkanTerbit,
  idRekam,
  onUnggahFoto,
  onHapusFoto,
  onUbahCaptionFoto,
  onUbahOrientasiFoto,
  onUbahStatus,
  onUbahCatatan,
  onUbahOverallStatus,
  onUbahNotes,
  onUbahTindakLanjut,
  onBatalkanTerbit,
  onMintaKonfirmasi,
  onHapusUnit,
  onHapusBulan,
}) => (
  <>
    <AparInspectionPhotos
      foto={foto}
      temuanFoto={temuanFoto}
      mengunggah={mengunggah}
      terbit={terbit}
      nilaiDraf={{ ...komponen, notes: catatanGabung, overallStatus }}
      powder={powder}
      kode={kode}
      onUnggahFoto={onUnggahFoto}
      onHapusFoto={onHapusFoto}
      onUbahCaptionFoto={onUbahCaptionFoto}
      onUbahOrientasiFoto={onUbahOrientasiFoto}
    />

    <AparComponentChecklist
      nilai={komponen}
      catatan={catatanKomponen}
      terbit={terbit}
      onUbahStatus={onUbahStatus}
      onUbahCatatan={onUbahCatatan}
    />

    <InspectionOutcomeField
      jumlahKomponen={7}
      placeholderCatatan="Tuliskan catatan temuan tambahan hasil pemeriksaan unit APAR…"
      placeholderTindakLanjut="Tuliskan tindakan rekomendasi perbaikan / isi ulang tabung…"
      overallStatus={overallStatus}
      isOverridden={isOverridden}
      terbit={terbit}
      notes={notes}
      tindakLanjut={tindakLanjut}
      onUbahOverallStatus={onUbahOverallStatus}
      onUbahNotes={onUbahNotes}
      onUbahTindakLanjut={onUbahTindakLanjut}
      tampilkanCatatanTambahan={false}
      tampilkanRekomendasi={false}
    />

    <InspectionModalFooter
      adaUnit={Boolean(onHapusUnit)}
      adaInspeksi={Boolean(inspeksi && onHapusBulan)}
      menghapusBulan={menghapusBulan}
      menghapusUnit={menghapusUnit}
      terbit={terbit}
      menerbitkan={menerbitkan}
      membatalkanTerbit={membatalkanTerbit}
      idRekam={idRekam}
      onMintaKonfirmasi={onMintaKonfirmasi}
      onBatalkanTerbit={onBatalkanTerbit}
    />
  </>
);
