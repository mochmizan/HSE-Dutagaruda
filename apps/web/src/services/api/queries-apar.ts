/** Mutasi inspeksi dan unit APAR. */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as k from './klien';
import {
  gagal,
  hapusInspeksiBesertaFoto,
  hapusUnitBesertaInspeksi,
  idZonaAtauBuat,
  kunci,
  type Period,
} from './queries-dasar';

// ── Mutasi APAR ──

export interface SimpanAparArgs extends k.MasukanInspeksiApar {
  id?: string;
}

export function useSimpanInspeksiApar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: SimpanAparArgs) =>
      id ? k.ubahInspeksiApar(id, body) : k.buatInspeksiApar(body),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.inspeksiApar });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

/** Batalkan terbit APAR: satu medan (`approval_status` → DRAFT), lalu baris di
 *  cache ditulis dari balasan server. Modal membaca mode baca-saja dari rekam,
 *  bukan dari dugaan lokal. */
export function useBatalkanTerbitApar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => k.ubahInspeksiApar(id, { approvalStatus: 'DRAFT' }),
    onSuccess: (row) => {
      qc.setQueryData<k.ApiInspeksiApar[]>(kunci.inspeksiApar, (lama) =>
        lama?.map((i) => (i.id === row.id ? row : i)),
      );
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.inspeksiApar });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useHapusInspeksiApar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => hapusInspeksiBesertaFoto('apar', id, k.hapusInspeksiApar),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.inspeksiApar });
      void qc.invalidateQueries({ queryKey: ['foto-inspeksi'] });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useHapusUnitApar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (unitId: string) =>
      hapusUnitBesertaInspeksi(qc, {
        kategori: 'apar',
        unitId,
        kunciInspeksi: kunci.inspeksiApar,
        kunciUnit: kunci.unitApar,
        hapusInspeksi: k.hapusInspeksiApar,
        hapusUnit: k.hapusUnitApar,
      }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.unitApar });
      void qc.invalidateQueries({ queryKey: kunci.inspeksiApar });
      void qc.invalidateQueries({ queryKey: kunci.zona });
      void qc.invalidateQueries({ queryKey: ['foto-inspeksi'] });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useBuatUnitApar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      siteId: string;
      zoneName: string;
      unit: Omit<k.MasukanUnitApar, 'siteId' | 'zoneId'>;
    }) =>
      (async () => {
        const zoneId = await idZonaAtauBuat(args.siteId, args.zoneName);
        return k.buatUnitApar({ ...args.unit, siteId: args.siteId, zoneId });
      })(),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.unitApar });
      void qc.invalidateQueries({ queryKey: kunci.zona });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useUbahUnitApar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      id: string;
      siteId?: string;
      zoneName?: string;
      body: Partial<k.MasukanUnitApar>;
    }) => {
      const payload: Partial<k.MasukanUnitApar> = { ...args.body };
      if (args.zoneName && args.siteId) {
        payload.zoneId = await idZonaAtauBuat(args.siteId, args.zoneName);
      }
      return k.ubahUnitApar(args.id, payload);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.unitApar });
      void qc.invalidateQueries({ queryKey: kunci.zona });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useSimpanRekomendasiApar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { siteId: string; period: Period; content: string }) =>
      k.simpanRekomendasiApar(args),
    onSuccess: (row, args) => {
      qc.setQueryData<k.ApiRekomendasiApar>(
        kunci.rekomendasiApar(args.siteId, args.period),
        row,
      );
    },
    onSettled: (_data, _err, args) => {
      void qc.invalidateQueries({
        queryKey: kunci.rekomendasiApar(args.siteId, args.period),
      });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}
