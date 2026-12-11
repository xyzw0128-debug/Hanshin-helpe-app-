import type { AppStateData, HomepageNotice } from '../types';

/**
 * 학교 공지(홈페이지 게시판) 읽음 기록. 학교 서버에는 읽음 정보가 없어 이 기기에만 둔다.
 * - schoolReadFrom: 이 기능을 처음 쓴 날의 기준일. 그 전 글은 읽은 것으로 봄 (처음부터 수십 개가 안 읽음으로 뜨지 않게)
 * - schoolReads: 학생이 직접 바꾼 값 (true 읽음, false 안 읽음)
 */
export const schoolKey = (n: Pick<HomepageNotice, 'boardId' | 'artclNo'>) => `${n.boardId}_${n.artclNo}`;

const digits = (s?: string) => (s || '').replace(/\D/g, '').slice(0, 8);

const START_DAYS = 3;
export function initialSchoolReadFrom(nowMs: number): string {
  const d = new Date(nowMs - START_DAYS * 86_400_000);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export function isSchoolRead(n: HomepageNotice, state: Pick<AppStateData, 'schoolReads' | 'schoolReadFrom'>): boolean {
  const own = state.schoolReads?.[schoolKey(n)];
  if (own !== undefined) return own;
  return !state.schoolReadFrom || digits(n.dateStr) < state.schoolReadFrom;
}

/** 게시판 목록에서 사라진 글의 기록은 지움 */
export function pruneSchoolReads(reads: Record<string, boolean>, notices: HomepageNotice[]): Record<string, boolean> {
  const alive = new Set(notices.map(schoolKey));
  return Object.fromEntries(Object.entries(reads).filter(([k]) => alive.has(k)));
}
