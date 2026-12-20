import React, { useRef, useState } from 'react';
import { ChevronDown, Folder, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import {
  useBuatKategoriSop,
  useHapusBerkasSop,
  useHapusKategoriSop,
  useKategoriSop,
  useUnggahBerkasSop,
} from '@/services/api/queries';

interface SidebarSopProps {
  isSupervisor: boolean;
  isActiveView: boolean;
  selectedFileId: string | null;
  onSelectFile: (fileId: string) => void;
  onFileDeleted?: (deletedId: string) => void;
  onCategoryDeleted?: (categoryFileIds: string[]) => void;
}

type TargetHapus =
  | { jenis: 'kategori'; id: string; nama: string; fileIds: string[] }
  | { jenis: 'berkas'; id: string; nama: string };

export const SidebarSop: React.FC<SidebarSopProps> = ({
  isSupervisor,
  isActiveView,
  selectedFileId,
  onSelectFile,
  onFileDeleted,
  onCategoryDeleted,
}) => {
  const { data: categories = [], isLoading } = useKategoriSop();
  const buatKategori = useBuatKategoriSop();
  const hapusKategori = useHapusKategoriSop();
  const unggahBerkas = useUnggahBerkasSop();
  const hapusBerkas = useHapusBerkasSop();

  const [terbuka, setTerbuka] = useState<Record<string, boolean>>({});
  const [tambahKategori, setTambahKategori] = useState(false);
  const [namaKategoriBaru, setNamaKategoriBaru] = useState('');
  const [konfirmasiHapus, setKonfirmasiHapus] = useState<TargetHapus | null>(null);
  const [unggahKategoriId, setUnggahKategoriId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toggleKategori = (id: string) => {
    setTerbuka((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const simpanKategoriBaru = () => {
    const nama = namaKategoriBaru.trim();
    if (!nama || buatKategori.isPending) {
      setTambahKategori(false);
      setNamaKategoriBaru('');
      return;
    }
    buatKategori.mutate(nama, {
      onSuccess: (created) => {
        setTambahKategori(false);
        setNamaKategoriBaru('');
        setTerbuka((prev) => ({ ...prev, [created.id]: true }));
      },
    });
  };

  const bukaPilihBerkas = (categoryId: string) => {
    setUnggahKategoriId(categoryId);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const tanganiPilihBerkas = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const catId = unggahKategoriId;
    e.target.value = '';
    if (!file || !catId) return;
    unggahBerkas.mutate(
      { categoryId: catId, file },
      {
        onSuccess: (created) => {
          setTerbuka((prev) => ({ ...prev, [catId]: true }));
          onSelectFile(created.id);
        },
      },
    );
  };

  const jalankanHapus = (target: TargetHapus) => {
    setKonfirmasiHapus(null);
    if (target.jenis === 'kategori') {
      hapusKategori.mutate(target.id, {
        onSuccess: () => onCategoryDeleted?.(target.fileIds),
      });
    } else {
      hapusBerkas.mutate(target.id, {
        onSuccess: () => onFileDeleted?.(target.id),
      });
    }
  };

  return (
    <div className="px-2 pt-4 pb-3 space-y-1">
      <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-[var(--muted)] flex items-center justify-between">
        <span>SOP</span>
        {isSupervisor && (
          <button
            type="button"
            onClick={() => {
              setTambahKategori(true);
              setNamaKategoriBaru('');
            }}
            title="Tambah kategori SOP"
            aria-label="Tambah kategori SOP"
            className="w-5 h-5 rounded-[3px] flex items-center justify-center text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-hover)] cursor-pointer pressable"
          >
            <Plus size={13} />
          </button>
        )}
      </div>

      {isSupervisor && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={tanganiPilihBerkas}
          className="hidden"
          aria-label="Unggah berkas SOP"
        />
      )}

      {isLoading && categories.length === 0 && (
        <div className="px-2.5 py-1 text-xs text-[var(--muted)] flex items-center gap-1.5">
          <Loader2 size={12} className="animate-spin" />
          <span>Memuat SOP…</span>
        </div>
      )}

      {!isLoading && categories.length === 0 && !tambahKategori && (
        <div className="px-2.5 py-1 text-xs text-[var(--muted)]">
          Belum ada dokumen SOP.
        </div>
      )}

      {categories.map((cat) => {
        const isOpen = Boolean(terbuka[cat.id]);
        const uploadingThis = unggahBerkas.isPending && unggahKategoriId === cat.id;

        return (
          <div key={cat.id}>
            <div className="w-full flex items-center gap-1 px-2 py-1 text-xs rounded-[4px] text-[var(--secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--primary)] group">
              <button
                type="button"
                onClick={() => toggleKategori(cat.id)}
                className="flex-1 min-w-0 flex items-center gap-1.5 cursor-pointer pressable-subtle text-left"
              >
                <ChevronDown
                  size={12}
                  className={`flex-shrink-0 text-[var(--muted)] transition-transform ${isOpen ? '' : '-rotate-90'}`}
                />
                <Folder size={13} className="flex-shrink-0 text-[var(--muted)]" />
                <span className="flex-1 truncate font-medium">{cat.name}</span>
                {cat.files.length > 0 && (
                  <span className="text-[10px] font-mono tabular-nums text-[var(--muted)]">
                    {cat.files.length}
                  </span>
                )}
              </button>

              {isSupervisor && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setKonfirmasiHapus({
                      jenis: 'kategori',
                      id: cat.id,
                      nama: cat.name,
                      fileIds: cat.files.map((f) => f.id),
                    });
                  }}
                  title={`Hapus kategori ${cat.name}`}
                  aria-label={`Hapus kategori ${cat.name}`}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded-[3px] text-[var(--muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 cursor-pointer transition-opacity"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>

            {isOpen && (
              <div className="ml-4 mt-0.5 space-y-0.5 border-l border-[var(--border)] pl-1.5">
                {cat.files.length === 0 && (
                  <div className="px-2 py-1 text-[11px] text-[var(--muted)] italic">
                    Belum ada berkas
                  </div>
                )}

                {cat.files.map((file) => {
                  const selected = isActiveView && selectedFileId === file.id;
                  const isPdf = file.fileType === 'pdf';
                  return (
                    <div
                      key={file.id}
                      className={`w-full flex items-center gap-1 px-1.5 py-1 text-xs rounded-[3px] group ${
                        selected
                          ? 'bg-[var(--bg-active)] font-semibold text-[var(--primary)]'
                          : 'text-[var(--secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--primary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectFile(file.id)}
                        title={file.title}
                        className="flex-1 min-w-0 flex items-center gap-1.5 cursor-pointer text-left"
                      >
                        <span
                          className={`flex-shrink-0 px-1 py-0.2 rounded-[3px] text-[9px] font-bold uppercase tracking-wide ${
                            isPdf
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {isPdf ? 'PDF' : 'XLSX'}
                        </span>
                        <span className="flex-1 truncate">{file.title}</span>
                      </button>

                      {isSupervisor && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setKonfirmasiHapus({
                              jenis: 'berkas',
                              id: file.id,
                              nama: file.title,
                            });
                          }}
                          title={`Hapus ${file.title}`}
                          aria-label={`Hapus ${file.title}`}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded-[3px] text-[var(--muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 cursor-pointer transition-opacity"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  );
                })}

                {isSupervisor && (
                  <button
                    type="button"
                    disabled={uploadingThis}
                    onClick={() => bukaPilihBerkas(cat.id)}
                    className="w-full flex items-center gap-1.5 px-2 py-1 text-[11px] rounded-[3px] text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
                  >
                    {uploadingThis ? (
                      <Loader2 size={11} className="animate-spin" />
                    ) : (
                      <Upload size={11} />
                    )}
                    <span>{uploadingThis ? 'Mengunggah…' : 'Unggah PDF / XLSX'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      {isSupervisor && tambahKategori && (
        <input
          autoFocus
          value={namaKategoriBaru}
          onChange={(e) => setNamaKategoriBaru(e.target.value)}
          onBlur={simpanKategoriBaru}
          onKeyDown={(e) => {
            if (e.key === 'Enter') simpanKategoriBaru();
            if (e.key === 'Escape') {
              setTambahKategori(false);
              setNamaKategoriBaru('');
            }
          }}
          placeholder="Nama kategori SOP baru…"
          aria-label="Nama kategori SOP baru"
          className="w-full text-xs bg-[var(--bg-main)] border border-[var(--border)] rounded-[4px] px-2.5 py-1 text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none"
        />
      )}

      <ConfirmModal
        isOpen={konfirmasiHapus !== null}
        title={
          konfirmasiHapus?.jenis === 'kategori'
            ? `Hapus Kategori SOP "${konfirmasiHapus.nama}"?`
            : `Hapus Dokumen SOP "${konfirmasiHapus?.nama ?? ''}"?`
        }
        message={
          konfirmasiHapus?.jenis === 'kategori'
            ? `Seluruh dokumen SOP di dalam kategori "${konfirmasiHapus.nama}" akan dihapus permanen.`
            : `Dokumen SOP "${konfirmasiHapus?.nama ?? ''}" akan dihapus permanen.`
        }
        confirmLabel="Hapus"
        accent="#dc2626"
        onClose={() => setKonfirmasiHapus(null)}
        onConfirm={() => {
          if (konfirmasiHapus) jalankanHapus(konfirmasiHapus);
        }}
      />
    </div>
  );
};
