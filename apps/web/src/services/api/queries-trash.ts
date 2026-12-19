import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as k from './klien';
import { kunci } from './queries-dasar';

export function useSampah() {
  return useQuery({
    queryKey: kunci.sampah,
    queryFn: async () => (await k.ambilSampah()).items,
  });
}

export function usePulihkanSampah() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => k.pulihkanSampah(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: kunci.sampah });
      void qc.invalidateQueries({ queryKey: kunci.zona });
      void qc.invalidateQueries({ queryKey: kunci.unitHidran });
      void qc.invalidateQueries({ queryKey: kunci.inspeksiHidran });
      void qc.invalidateQueries({ queryKey: kunci.unitApar });
      void qc.invalidateQueries({ queryKey: kunci.inspeksiApar });
      void qc.invalidateQueries({ queryKey: kunci.kotakP3k });
      void qc.invalidateQueries({ queryKey: kunci.inspeksiP3k });
      void qc.invalidateQueries({ queryKey: kunci.laporanPatroli });
      void qc.invalidateQueries({ queryKey: ['umpan'] });
    },
  });
}

export function useHapusPermanenSampah() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => k.hapusPermanenSampah(id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: kunci.sampah });
    },
  });
}
