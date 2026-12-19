import type { Dispatch, SetStateAction } from 'react';
import type { InspectionReport, OverallStatus } from '../../types/hse';

export function buatPengubahCatatan<K extends string = string>(
  set: Dispatch<SetStateAction<Record<string, string>>>,
): (key: K, value: string) => void {
  return (key, value) => set((prev) => ({ ...prev, [key]: value }));
}

export function buatPengubahStatusAkhir(
  setStatus: (value: OverallStatus) => void,
  setOverridden: (value: boolean) => void,
): (value: OverallStatus) => void {
  return (value) => {
    setStatus(value);
    setOverridden(true);
  };
}

export function buatKonfirmasiHapus(
  onHapusBulan?: () => void,
  onHapusUnit?: () => void,
): (cakupan: 'UNIT' | 'BULAN') => void {
  return (cakupan) => {
    if (cakupan === 'BULAN') onHapusBulan?.();
    else onHapusUnit?.();
  };
}

export async function terbitkanLaporan(
  report: InspectionReport,
  kirim: (report: InspectionReport) => void | Promise<void>,
  setSibuk: (sibuk: boolean) => void,
): Promise<void> {
  setSibuk(true);
  try {
    await kirim(report);
  } catch {
    // onError mutasi sudah melaporkan pesannya; form tetap terbuka.
  } finally {
    setSibuk(false);
  }
}
