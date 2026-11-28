/** 하단 탭 (docs/ia-redesign.md 2.1) */
export type MainTab = 'home' | 'todo' | 'news' | 'classes' | 'academics';
/** 할 일 탭의 하위 화면 */
export type TodoSub = 'assignments' | 'lectures';
/** 학사 탭의 하위 화면 (학사 허브는 3단계에서) */
export type AcademicSub = 'grades' | 'graduation';

/** 뒤로가기로 돌아갈 화면 (탭 + 탭 안의 하위 화면) */
export interface ViewState {
  tab: MainTab;
  todoSub: TodoSub;
  academic: AcademicSub;
}

export const MAX_NAV_HISTORY = 20;

export const sameView = (a: ViewState, b: ViewState) =>
  a.tab === b.tab && a.todoSub === b.todoSub && a.academic === b.academic;

/**
 * cur → next로 옮길 때의 뒤로가기 기록.
 * 홈 탭으로 가면 비움(홈에서는 종료 안내), 그 외에는 직전 화면을 쌓되 같은 화면은 한 번만 남겨
 * 탭을 오가도 뒤로가기가 같은 화면을 여러 번 거치지 않게 한다.
 */
export function nextNavHistory(history: ViewState[], cur: ViewState, next: ViewState): ViewState[] {
  if (sameView(cur, next)) return history;
  if (next.tab === 'home') return [];
  return [...history.filter(v => !sameView(v, cur) && !sameView(v, next)), cur].slice(-MAX_NAV_HISTORY);
}

/** 알림·위젯이 열 화면. item은 그 화면에서 바로 열 항목 종류 */
export interface ResolvedOpenTarget {
  view: Partial<ViewState> & { tab: MainTab };
  item?: 'assignment' | 'notice';
}

/**
 * 알림·위젯의 화면 지정 문자열("탭:하위")을 앱 화면으로 바꿈. 모르는 값이면 null.
 * 업데이트 전에 이미 떠 있던 알림·예약된 마감 알림을 위해 옛 이름(lms:*, academics:schedule)도 받는다
 * (docs/ia-redesign.md 4.1 변환표, 최소 두 버전 유지).
 */
export function resolveOpenTarget(target: string, itemId?: string | null): ResolvedOpenTarget | null {
  const [tab, sub] = (target || '').split(':');
  if (tab === 'home') return { view: { tab: 'home' } };
  if ((tab === 'todo' || tab === 'lms') && (sub === 'assignments' || sub === 'lectures')) {
    return { view: { tab: 'todo', todoSub: sub }, ...(sub === 'assignments' && itemId ? { item: 'assignment' } : {}) };
  }
  if ((tab === 'news' || tab === 'lms') && sub === 'notices') {
    return { view: { tab: 'news' }, ...(itemId ? { item: 'notice' } : {}) };
  }
  // 학교 공지·일정 화면은 4단계에서 생김 → 그때까지는 학교 공지는 홈(공지 카드), 일정은 학사 탭
  if (tab === 'news' && sub === 'school') return { view: { tab: 'home' } };
  if ((tab === 'news' && sub === 'schedule') || (tab === 'academics' && sub === 'schedule')) {
    return { view: { tab: 'academics' } };
  }
  if (tab === 'classes') return { view: { tab: 'classes' } };
  if (tab === 'academics') {
    return { view: sub === 'grades' || sub === 'graduation' ? { tab: 'academics', academic: sub } : { tab: 'academics' } };
  }
  return null;
}
