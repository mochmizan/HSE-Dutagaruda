import React, { useEffect, useRef, useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useKonteksLokasi } from '../konteksLokasi';
import { useBuatProyek, useDaftarProyek, useHapusProyek, usePindahProyek, useSesi, useUbahProyek } from '../auth/sesi';
import { useBuatLokasi, useHapusLokasi, useUbahLokasi, useUnitHidran, useUnitApar, useKotakP3k } from '@/services/api/queries';
import { buatAksiSidebar } from './aksiSidebar';
import { MenuKonteks } from './MenuKonteks';
import { SidebarLokasi } from './SidebarLokasi';
import { SidebarNavigasi } from './SidebarNavigasi';
import { SidebarPengguna } from './SidebarPengguna';
import { SidebarProyek } from './SidebarProyek';
import { SidebarSop } from './SidebarSop';
import { TombolPerluas } from './TombolPerluas';
import type { MenuAksi, ViewHalaman } from './sidebarTypes';

export { TombolPerluas };

interface HseSidebarProps {
  isSupervisor: boolean;
  selectedSopFileId: string | null;
  onSelectSopFile: (fileId: string) => void;
  onSopFileDeleted?: (deletedId: string) => void;
  onSopCategoryDeleted?: (categoryFileIds: string[]) => void;
  isDarkMode: boolean;
  onToggleTheme: (e?: React.MouseEvent) => void;
  currentView?: ViewHalaman;
  onNavigateView?: (view: ViewHalaman) => void;
  namaPengguna: string;
  onKeluar: () => void;
  keluarBerjalan?: boolean;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
}

export const HseSidebar: React.FC<HseSidebarProps> = ({
  isSupervisor,
  selectedSopFileId,
  onSelectSopFile,
  onSopFileDeleted,
  onSopCategoryDeleted,
  isDarkMode,
  onToggleTheme,
  currentView = 'dashboard',
  onNavigateView,
  namaPengguna,
  onKeluar,
  keluarBerjalan = false,
  isCollapsed,
  onToggleCollapsed,
}) => {
  const lokasi = useKonteksLokasi();
  const sesi = useSesi();
  const daftarProyek = useDaftarProyek();
  const pindahProyek = usePindahProyek();
  const [proyekTerbuka, setProyekTerbuka] = useState(false);
  const buatLokasi = useBuatLokasi();
  const ubahLokasi = useUbahLokasi();
  const buatProyek = useBuatProyek();
  const ubahProyek = useUbahProyek();
  const hapusProyek = useHapusProyek();
  const hapusLokasi = useHapusLokasi();

  const unitHidran = useUnitHidran();
  const unitApar = useUnitApar();
  const kotakP3k = useKotakP3k();
  const hitungLokasi = (siteId: string) => ({
    hydrant: (unitHidran.data ?? []).filter((u) => u.siteId === siteId).length,
    apar: (unitApar.data ?? []).filter((u) => u.siteId === siteId).length,
    p3k: (kotakP3k.data ?? []).filter((b) => b.siteId === siteId).length,
  });

  const [menu, setMenu] = useState<MenuAksi | null>(null);
  const [konfirmasiHapus, setKonfirmasiHapus] = useState<MenuAksi | null>(null);

  useEffect(() => {
    if (!menu) return;
    const tutup = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('[data-menu-aksi]')) return;
      setMenu(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('pointerdown', tutup);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', tutup);
      window.removeEventListener('keydown', esc);
    };
  }, [menu]);

  const [tambahProyek, setTambahProyek] = useState(false);
  const [namaProyekBaru, setNamaProyekBaru] = useState('');
  const [suntingProyekId, setSuntingProyekId] = useState<string | null>(null);
  const [namaProyekSunting, setNamaProyekSunting] = useState('');

  const [lokasiTerbuka, setLokasiTerbuka] = useState<string | null>(null);
  const autoOpened = useRef(false);
  useEffect(() => {
    if (!autoOpened.current && lokasi.siteId) {
      autoOpened.current = true;
      setLokasiTerbuka(lokasi.siteId);
    }
  }, [lokasi.siteId]);

  const [tambahLokasi, setTambahLokasi] = useState(false);
  const [namaBaru, setNamaBaru] = useState('');
  const [suntingId, setSuntingId] = useState<string | null>(null);
  const [namaSunting, setNamaSunting] = useState('');

  const proyek = {
    terbuka: proyekTerbuka,
    setTerbuka: setProyekTerbuka,
    tambah: tambahProyek,
    setTambah: setTambahProyek,
    namaBaru: namaProyekBaru,
    setNamaBaru: setNamaProyekBaru,
    suntingId: suntingProyekId,
    setSuntingId: setSuntingProyekId,
    namaSunting: namaProyekSunting,
    setNamaSunting: setNamaProyekSunting,
  };

  const lokasiSeksi = {
    terbukaId: lokasiTerbuka,
    setTerbukaId: setLokasiTerbuka,
    tambah: tambahLokasi,
    setTambah: setTambahLokasi,
    namaBaru,
    setNamaBaru,
    suntingId,
    setSuntingId,
    namaSunting,
    setNamaSunting,
  };

  const {
    simpanProyekBaru,
    simpanNamaProyek,
    mulaiSunting,
    mintaHapus,
    jalankanHapus,
    simpanLokasiBaru,
    simpanNamaSunting,
  } = buatAksiSidebar({
    menu,
    setMenu,
    setKonfirmasiHapus,
    lokasi,
    daftarProyek: daftarProyek.data ?? [],
    perusahaanId: sesi.data?.perusahaanId,
    buatProyek,
    ubahProyek,
    hapusProyek,
    pindahProyek,
    buatLokasi,
    ubahLokasi,
    hapusLokasi,
    proyek,
    lokasiSeksi,
  });

  if (isCollapsed) {
    return null;
  }

  return (
    <aside className="w-64 h-screen border-r border-[var(--border)] bg-[var(--bg-sidebar)] flex flex-col justify-between select-none flex-shrink-0 z-30 transition-[width] duration-200 ease-[var(--ease-out)] font-sans">
      <div className="flex flex-col flex-1 min-h-0 overflow-y-auto">
        <SidebarProyek
          namaProyek={lokasi.namaProyek}
          onToggleCollapsed={onToggleCollapsed}
          keadaan={proyek}
          daftar={daftarProyek.data ?? []}
          perusahaanId={sesi.data?.perusahaanId ?? null}
          pindahBerjalan={pindahProyek.isPending}
          onPindah={(id) => pindahProyek.mutate(id)}
          onBukaMenu={setMenu}
          onSimpanSunting={simpanNamaProyek}
          onSimpanBaru={simpanProyekBaru}
        />

        <SidebarNavigasi currentView={currentView} onNavigateView={onNavigateView} />

        <SidebarLokasi
          daftar={lokasi.daftarLokasi}
          siteId={lokasi.siteId}
          onPilih={lokasi.pilihLokasi}
          keadaan={lokasiSeksi}
          currentView={currentView}
          onNavigateView={onNavigateView}
          hitungLokasi={hitungLokasi}
          onBukaMenu={setMenu}
          onSimpanSunting={simpanNamaSunting}
          onSimpanBaru={simpanLokasiBaru}
        />

        <SidebarSop
          isSupervisor={isSupervisor}
          isActiveView={currentView === 'sop'}
          selectedFileId={selectedSopFileId}
          onSelectFile={onSelectSopFile}
          onFileDeleted={onSopFileDeleted}
          onCategoryDeleted={onSopCategoryDeleted}
        />
      </div>

      <SidebarPengguna
        namaPengguna={namaPengguna}
        isDarkMode={isDarkMode}
        onToggleTheme={onToggleTheme}
        onKeluar={onKeluar}
        keluarBerjalan={keluarBerjalan}
      />

      {menu && <MenuKonteks menu={menu} onSunting={mulaiSunting} onHapus={mintaHapus} />}

      <ConfirmModal
        isOpen={konfirmasiHapus !== null}
        title={
          konfirmasiHapus?.jenis === 'proyek'
            ? `Hapus Proyek "${konfirmasiHapus.nama}"?`
            : `Hapus Lokasi "${konfirmasiHapus?.nama ?? ''}"?`
        }
        message={
          konfirmasiHapus?.jenis === 'proyek'
            ? `Seluruh lokasi dan data di dalam proyek "${konfirmasiHapus.nama}" akan dihapus permanen dan tidak dapat dipulihkan.`
            : `Seluruh zona, unit, dan inspeksi di dalam lokasi "${konfirmasiHapus?.nama ?? ''}" akan dipindahkan ke Sampah & Backup dan dapat dipulihkan dalam 30 hari.`
        }
        confirmLabel={konfirmasiHapus?.jenis === 'proyek' ? 'Hapus Permanen' : 'Hapus Lokasi'}
        accent="#dc2626"
        onClose={() => setKonfirmasiHapus(null)}
        onConfirm={() => {
          if (konfirmasiHapus) jalankanHapus(konfirmasiHapus);
        }}
      />
    </aside>
  );
};
