import React from 'react';

interface InspectionModalShellProps {
  header: React.ReactNode;
  konfirmasi: React.ReactNode;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  children: React.ReactNode;
}

export const InspectionModalShell: React.FC<InspectionModalShellProps> = ({
  header,
  konfirmasi,
  onSubmit,
  onClose,
  children,
}) => (
  <div
    className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 select-none"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div className="bg-[var(--bg-modal)] border border-[var(--border)] rounded-[8px] shadow-popover w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden emil-modal">
      {header}

      <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
        {children}
      </form>

      {konfirmasi}
    </div>
  </div>
);
