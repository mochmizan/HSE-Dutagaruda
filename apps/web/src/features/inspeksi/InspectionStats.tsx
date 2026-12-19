import React from 'react';
import { KartuStatistik } from '@/features/pageChrome';

interface InspectionStatsProps {
  totalUnits: number;
  jumlahZona: number;
  completed: number;
  judulTotal: string;
  ikon: string;
  labelUnit: string;
}

export const InspectionStats: React.FC<InspectionStatsProps> = ({
  totalUnits,
  jumlahZona,
  completed,
  judulTotal,
  ikon,
  labelUnit,
}) => (
  <div className="no-print grid grid-cols-2 gap-3 mb-4">
    <KartuStatistik
      nada="netral"
      judul={judulTotal}
      nilai={totalUnits}
      rincian={`${jumlahZona} Zona Terpantau · Kantor Pusat`}
      ikon={ikon}
      kaki="Wajib periksa 1x per bulan"
    />
    <KartuStatistik
      nada="hijau"
      judul="Selesai Diperiksa"
      nilai={completed}
      rincian={`dari ${totalUnits} unit ${labelUnit} terdaftar`}
      ikon="✅"
      lencana="Terverifikasi"
      kaki="Laporan pemeriksaan telah diterbitkan"
    />
  </div>
);
