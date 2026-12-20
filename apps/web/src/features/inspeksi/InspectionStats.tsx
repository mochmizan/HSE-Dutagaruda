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
  completed,
  judulTotal,
  ikon,
}) => (
  <div className="no-print grid grid-cols-2 gap-3 mb-4">
    <KartuStatistik
      nada="netral"
      judul={judulTotal}
      nilai={totalUnits}
      ikon={ikon}
    />
    <KartuStatistik
      nada="hijau"
      judul="Selesai Diperiksa"
      nilai={completed}
      ikon="✅"
      lencana="Terverifikasi"
    />
  </div>
);
