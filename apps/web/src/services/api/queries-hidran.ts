/** Mutasi inspeksi dan unit Hydrant. */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as k from './klien';
import {
  gagal,
  hapusInspeksiBesertaFoto,
  hapusUnitBesertaInspeksi,
  idZonaAtauBuat,
  kunci,
} from './queries-dasar';

// ── Mutasi hidran ──

export interface SimpanHidranArgs extends k.MasukanInspeksiHidran {
  /** ID inspeksi lama bila sudah ada untuk unit+bulan ini. */
  id?: string;
}

export function useSimpanInspeksiHidran() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: SimpanHidranArgs) =>
      id ? k.ubahInspeksiHidran(id, body) : k.buatInspeksiHidran(body),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.inspeksiHidran });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

/** Batalkan terbit rekam yang terbit. Satu medan saja (`approval_status` →
 *  `DRAFT`) supaya komponen/notes dari cache lama tak menimpa perubahan orang
 *  lain, dan baris di cache ditulis dari balasan server. Modal membuka form dari
 *  rekam itu, bukan dari dugaan lokal, jadi refetch latar tak bisa membuka
 *  rekam yang masih terbit. */
export function useBatalkanTerbitHidran() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => k.ubahInspeksiHidran(id, { approvalStatus: 'DRAFT' }),
    onSuccess: (row) => {
      qc.setQueryData<k.ApiInspeksiHidran[]>(kunci.inspeksiHidran, (lama) =>
        lama?.map((i) => (i.id === row.id ? row : i)),
      );
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.inspeksiHidran });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useHapusInspeksiHidran() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => hapusInspeksiBesertaFoto('hydrant', id, k.hapusInspeksiHidran),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.inspeksiHidran });
      void qc.invalidateQueries({ queryKey: ['foto-inspeksi'] });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useHapusUnitHidran() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (unitId: string) =>
      hapusUnitBesertaInspeksi(qc, {
        kategori: 'hydrant',
        unitId,
        kunciInspeksi: kunci.inspeksiHidran,
        kunciUnit: kunci.unitHidran,
        hapusInspeksi: k.hapusInspeksiHidran,
        hapusUnit: k.hapusUnitHidran,
      }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.unitHidran });
      void qc.invalidateQueries({ queryKey: kunci.inspeksiHidran });
      void qc.invalidateQueries({ queryKey: kunci.zona });
      void qc.invalidateQueries({ queryKey: ['foto-inspeksi'] });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useBuatUnitHidran() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { siteId: string; zoneName: string; kode: string }) =>
      (async () => {
        const zoneId = await idZonaAtauBuat(args.siteId, args.zoneName);
        return k.buatUnitHidran({ siteId: args.siteId, zoneId, kode: args.kode });
      })(),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.unitHidran });
      void qc.invalidateQueries({ queryKey: kunci.zona });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useUbahUnitHidran() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: {
      id: string;
      siteId?: string;
      zoneName?: string;
      body: Partial<k.MasukanUnitHidran>;
    }) => {
      const payload: Partial<k.MasukanUnitHidran> = { ...args.body };
      if (args.zoneName && args.siteId) {
        payload.zoneId = await idZonaAtauBuat(args.siteId, args.zoneName);
      }
      return k.ubahUnitHidran(args.id, payload);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.unitHidran });
      void qc.invalidateQueries({ queryKey: kunci.zona });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

/**
 * Simpan urutan tampil unit satu lokasi (Hydrant atau APAR).
 *
 * Perubahan ditulis optimistis ke cache lebih dulu supaya baris tidak melompat
 * balik saat menunggu jaringan, lalu daftar diambil ulang dari server. Bila
 * server menolak, `onError` mengembalikan cache ke keadaan sebelumnya — tanpa
 * itu tabel akan menampilkan urutan yang tidak pernah tersimpan.
 */
export function useUrutkanUnit(kategori: 'hydrant' | 'apar') {
  const qc = useQueryClient();
  const kunciDaftar = kategori === 'hydrant' ? kunci.unitHidran : kunci.unitApar;
  const simpan = kategori === 'hydrant' ? k.simpanUrutanUnitHidran : k.simpanUrutanUnitApar;

  return useMutation({
    mutationFn: (args: { siteId: string; ids: string[] }) => simpan(args.siteId, args.ids),

    onMutate: async ({ siteId, ids }) => {
      await qc.cancelQueries({ queryKey: kunciDaftar });
      const sebelumnya = qc.getQueriesData<{ id: string; siteId: string }[]>({
        queryKey: kunciDaftar,
      });
      const posisi = new Map(ids.map((id, i) => [id, i]));

      for (const [kunciQuery, data] of sebelumnya) {
        if (!data) continue;
        qc.setQueryData(
          kunciQuery,
          data.map((u) =>
            u.siteId === siteId && posisi.has(u.id) ? { ...u, sortOrder: posisi.get(u.id)! } : u,
          ),
        );
      }
      return { sebelumnya };
    },

    onError: (err, _args, ctx) => {
      for (const [kunciQuery, data] of ctx?.sebelumnya ?? []) {
        qc.setQueryData(kunciQuery, data);
      }
      window.alert(gagal(err));
    },

    onSettled: () => void qc.invalidateQueries({ queryKey: kunciDaftar }),
  });
}
