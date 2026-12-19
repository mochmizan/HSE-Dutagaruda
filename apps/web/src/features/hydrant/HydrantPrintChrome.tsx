import React from 'react';
import { PENANDATANGAN_DEFAULT } from '@/lib/penandatanganDefault';

/** Blok tanda tangan tiga kolom pada lembar cetak Hydrant. */
export const HydrantPrintSignatures: React.FC<{ selaluTampil?: boolean }> = ({ selaluTampil }) => (
  <div className={`${selaluTampil ? 'block' : 'hidden print:block'} pt-8 mt-8 border-t border-black print:break-inside-avoid`}>
    <div className="grid grid-cols-3 gap-6 text-center text-xs text-black">
      <div>
        <p className="font-semibold">Petugas Pemeriksa (Inspector)</p>
        <div className="h-16"></div>
        <p className="font-bold underline">( {PENANDATANGAN_DEFAULT.petugas.nama} )</p>
        <p className="text-[10px] text-gray-700">{PENANDATANGAN_DEFAULT.petugas.jabatan}</p>
      </div>
      <div>
        <p className="font-semibold">Diverifikasi Oleh (Supervisor)</p>
        <div className="h-16"></div>
        <p className="font-bold underline">( {PENANDATANGAN_DEFAULT.verifikator.nama} )</p>
        <p className="text-[10px] text-gray-700">{PENANDATANGAN_DEFAULT.verifikator.jabatan}</p>
      </div>
      <div>
        <p className="font-semibold">Disetujui Oleh (Site Manager)</p>
        <div className="h-16"></div>
        <p className="font-bold underline">( {PENANDATANGAN_DEFAULT.pengesah.nama} )</p>
        <p className="text-[10px] text-gray-700">{PENANDATANGAN_DEFAULT.pengesah.jabatan}</p>
      </div>
    </div>
  </div>
);
