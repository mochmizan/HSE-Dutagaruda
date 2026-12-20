import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as k from './klien';
import { gagal } from './queries-dasar';

export type { ApiSopCategory, ApiSopFile } from './klien';
export { urlKontenSop } from './klien';

export const kunciSop = ['sop'] as const;
export const kunciKategoriSop = [...kunciSop, 'kategori'] as const;

export function useKategoriSop() {
  return useQuery({
    queryKey: kunciKategoriSop,
    queryFn: async () => {
      const res = await k.ambilKategoriSop();
      return res.items;
    },
    staleTime: 30_000,
  });
}

export function useBuatKategoriSop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => k.buatKategoriSop(name),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunciSop });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useHapusKategoriSop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => k.hapusKategoriSop(id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunciSop });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useUnggahBerkasSop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { categoryId: string; file: File; title?: string }) =>
      k.unggahBerkasSop(args.categoryId, args.file, args.title),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunciSop });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}

export function useHapusBerkasSop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => k.hapusBerkasSop(id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunciSop });
    },
    onError: (err) => window.alert(gagal(err)),
  });
}
