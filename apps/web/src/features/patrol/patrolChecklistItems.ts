export type PatrolChecklistAnswer = 'YA' | 'TIDAK' | 'NA';

export interface PatrolChecklistQuestion {
  no: number;
  group: 1 | 2 | 3;
  text: string;
}

export interface PatrolChecklistItemState {
  no: number;
  answer: PatrolChecklistAnswer;
  comment: string;
}

export const PATROL_CHECKLIST_DOC_NO = 'DPP/FO/48/K3/02/01';

export const PATROL_CHECKLIST_QUESTIONS: readonly PatrolChecklistQuestion[] = [
  {
    no: 1,
    group: 1,
    text: 'Apakah sudah disediakan Alat Pelindung Diri (APD) di area kerja ?',
  },
  {
    no: 2,
    group: 1,
    text: 'Apakah sudah terpasang sign/tanda tanda K3 di area kerja?',
  },
  {
    no: 3,
    group: 1,
    text: 'Apakah sudah diterapkan 5R di lokasi?',
  },
  {
    no: 4,
    group: 2,
    text: 'Apakah sudah diberikan training awareness HSE kepada Tenaga Alih Daya (TAD)?',
  },
  {
    no: 5,
    group: 2,
    text: 'Apakah sudah diberikan training 5R kepada TAD?',
  },
  {
    no: 6,
    group: 3,
    text: 'Apakah ada temuan tentang penggunaan APD yang tidak konsisten?',
  },
  {
    no: 7,
    group: 3,
    text: 'Apakah ada temuan tentang tindakan unsafe act/condition di lapangan?',
  },
] as const;

export function createDefaultChecklistItems(): PatrolChecklistItemState[] {
  return PATROL_CHECKLIST_QUESTIONS.map((q) => ({
    no: q.no,
    answer: 'NA',
    comment: '',
  }));
}

export function mergeChecklistItems(
  saved?: ReadonlyArray<{ no: number; answer: PatrolChecklistAnswer; comment?: string }> | null,
): PatrolChecklistItemState[] {
  const byNo = new Map<number, { answer: PatrolChecklistAnswer; comment: string }>();
  if (saved) {
    for (const item of saved) {
      byNo.set(item.no, { answer: item.answer, comment: item.comment ?? '' });
    }
  }
  return PATROL_CHECKLIST_QUESTIONS.map((q) => {
    const existing = byNo.get(q.no);
    return {
      no: q.no,
      answer: existing?.answer ?? 'NA',
      comment: existing?.comment ?? '',
    };
  });
}
