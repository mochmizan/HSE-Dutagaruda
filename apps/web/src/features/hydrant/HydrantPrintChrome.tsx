import React from 'react';

/** Blok tanda tangan tiga kolom pada lembar cetak Hydrant. */
export const HydrantPrintSignatures: React.FC<{ selaluTampil?: boolean }> = ({ selaluTampil }) => (
  <div className={`${selaluTampil ? 'block' : 'hidden print:block'} pt-8 mt-8 border-t border-black print:break-inside-avoid`}>
    <div className="grid grid-cols-3 gap-6 text-center text-xs text-black">
      <div>
        <p className="font-semibold">Petugas Pemeriksa (Inspector)</p>
        <div className="h-16"></div>
        <p className="font-bold underline">( Takamay Jason Hermantika Irsyad )</p>
        <p className="text-[10px] text-gray-700">Junior HSE Analyst</p>
      </div>
      <div>
        <p className="font-semibold">Diverifikasi Oleh (Supervisor)</p>
        <div className="h-16"></div>
        <p className="font-bold underline">( Budi Santoso )</p>
        <p className="text-[10px] text-gray-700">HSE Officer &amp; Koordinator</p>
      </div>
      <div>
        <p className="font-semibold">Disetujui Oleh (Site Manager)</p>
        <div className="h-16"></div>
        <p className="font-bold underline">( Hizri )</p>
        <p className="text-[10px] text-gray-700">Governance, Risk, HSE & Quality Group Head</p>
      </div>
    </div>
  </div>
);
