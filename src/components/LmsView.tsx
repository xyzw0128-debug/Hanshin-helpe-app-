import React, { useEffect, useMemo, useState } from 'react';
import { RotateCw, CheckCircle, Search, Settings, X } from 'lucide-react';
import { AppStateData, AssignmentItem, LectureItem, NoticeItem } from '../types';
import { SubjectFilter } from './SubjectFilter';
import { AssignmentCard } from './AssignmentCard';
import { LectureCard } from './LectureCard';
import { NoticeCard } from './NoticeCard';
import { formatSyncTime, parseNoticeDate } from '../utils/date';
import { isActiveAssignment, isActiveLecture, isQuizItem } from '../utils/lmsItems';
import { parseLectureDeadline } from '../services/lmsScraper';
import type { NewsSub, TodoSub } from '../utils/navHistory';
import { useNow } from '../hooks/useNow';
import { HeaderIconButton, HeaderTabs, HeaderTitleRow } from './TabHeader';

/** 할 일 탭(과제·퀴즈, 강의)과 소식 탭(과목 공지)이 나눠 쓰는 LMS 목록 화면 */
export type LmsSubTab = TodoSub | NewsSub;

interface LmsViewProps {
  state: AppStateData;
  /** 이 탭에 있는 하위 화면 (검색 결과 수를 보여 줄 범위) */
  tabs: LmsSubTab[];
  subTab: LmsSubTab;
  onSubTabChange: (sub: LmsSubTab) => void;
  readNoticeIds: Set<string>;
  onOpenAssignment: (a: AssignmentItem) => void;
  onOpenNotice: (n: NoticeItem) => void;
  onMarkAllRead: (ids: string[]) => void;
  /** 검색어 (null = 검색 닫힘) */
  query: string | null;
  /** 과목 공지를 안 읽음만으로 열기 (묶음 알림) */
  initialUnreadOnly?: boolean;
}

/** 제목·과목명에서 찾기: 띄어 쓴 낱말이 모두 들어 있으면 일치 (대소문자·띄어쓰기 무시) */
const normalize = (s: string) => (s || '').toLowerCase().replace(/\s+/g, '');
export function matchesQuery(item: { title: string; courseNm: string }, query: string): boolean {
  const haystack = normalize(`${item.title} ${item.courseNm}`);
  return (query || '')
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean)
    .every(term => haystack.includes(term));
}

export const EmptyBox: React.FC<{ text: string }> = ({ text }) => (
  <div className="p-8 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800">
    <p className="text-xs font-bold text-zinc-600 dark:text-zinc-300">{text}</p>
  </div>
);

/** 할 일 상태 거르기: 미완료 = 마감 전 미제출·미수강, 완료 = 제출·수강함, 모두 = 마감이 지난 미제출까지 전부 */
export type TodoStatus = 'pending' | 'done' | 'all';
const STATUS_OPTIONS: Array<{ id: TodoStatus; label: string }> = [
  { id: 'pending', label: '미완료' },
  { id: 'done', label: '완료' },
  { id: 'all', label: '모두' },
];

/** 작은 알약 모양 선택 버튼 묶음 (상태 거르기, 안 읽음만 등) */
export function Chips<T extends string>({
  options,
  active,
  onChange,
  label,
}: {
  options: Array<{ id: T; label: string }>;
  active: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1.5">
      {options.map(o => {
        const on = o.id === active;
        return (
          <button
            key={o.id}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
              on
                ? 'bg-hs-700 dark:bg-hs-500 text-white'
                : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

type TodoRow =
  | { kind: 'assignment'; item: AssignmentItem; ms: number; active: boolean; done: boolean }
  | { kind: 'lecture'; item: LectureItem; ms: number; active: boolean; done: boolean };

/**
 * 진행 중은 마감 빠른 순, 그 밖(완료·마감 지남)은 그 뒤에 최근 마감 순.
 * 마감일이 없는 항목(Infinity)은 어느 쪽에서든 맨 아래 (Infinity끼리 빼면 NaN이라 따로 비교)
 */
export function sortTodoRows<T extends { active: boolean; ms: number }>(rows: T[]): T[] {
  const cmp = (x: number, y: number) => (x === y ? 0 : x < y ? -1 : 1);
  return [...rows].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    const aNone = !Number.isFinite(a.ms);
    const bNone = !Number.isFinite(b.ms);
    if (aNone || bNone) return aNone === bNone ? 0 : aNone ? 1 : -1;
    return a.active ? cmp(a.ms, b.ms) : cmp(b.ms, a.ms);
  });
}

/**
 * 할 일 목록: 과제·퀴즈와 온라인 강의를 마감순으로 (sub가 'all'이면 섞고 종류 꼬리표).
 * 할 일 탭과 수업 > 과목 상세가 함께 쓴다. 상태 거르기는 검색 중에는 무시(모두에서 찾음)
 */
export const TodoList: React.FC<{
  assignments: AssignmentItem[];
  lectures: LectureItem[];
  sub: TodoSub;
  query?: string;
  onOpenAssignment: (a: AssignmentItem) => void;
  /** 저장된 과목이 없을 때(첫 동기화 전) 문구 */
  notSynced?: boolean;
}> = ({ assignments, lectures, sub, query, onOpenAssignment, notSynced }) => {
  const nowMs = useNow().getTime();
  const [status, setStatus] = useState<TodoStatus>('pending');
  const q = (query || '').trim();
  const effective: TodoStatus = q ? 'all' : status;

  const rows = useMemo(() => {
    const out: TodoRow[] = [];
    if (sub !== 'lectures') {
      for (const a of assignments) {
        const ms = a.deadlineDate ? new Date(a.deadlineDate).getTime() : Infinity;
        out.push({ kind: 'assignment', item: a, ms, active: isActiveAssignment(a, nowMs), done: a.isSubmitted });
      }
    }
    if (sub !== 'assignments') {
      for (const l of lectures) {
        out.push({ kind: 'lecture', item: l, ms: parseLectureDeadline(l.periodStr), active: isActiveLecture(l, nowMs), done: l.isAttended });
      }
    }
    return sortTodoRows(out);
  }, [assignments, lectures, sub, nowMs]);

  const shown = rows.filter(r => (effective === 'pending' ? r.active : effective === 'done' ? r.done : true));
  // 받침에 맞춘 조사: 할 일이 / 과제·퀴즈가 / 온라인 강의가
  const kindName = sub === 'lectures' ? '온라인 강의가' : sub === 'assignments' ? '과제·퀴즈가' : '할 일이';
  const emptyText = q
    ? '검색 결과가 없어요.'
    : notSynced
    ? 'LMS 동기화를 진행해주세요.'
    : effective === 'pending'
    ? `남은 ${kindName} 없어요.`
    : effective === 'done'
    ? `완료한 ${kindName} 없어요.`
    : `${kindName} 없어요.`;

  return (
    <div className="space-y-2.5">
      {!q && <Chips<TodoStatus> label="상태" options={STATUS_OPTIONS} active={status} onChange={setStatus} />}
      {shown.length === 0 ? (
        <EmptyBox text={emptyText} />
      ) : (
        shown.map(r =>
          r.kind === 'assignment' ? (
            <AssignmentCard
              key={r.item.id}
              item={r.item}
              nowMs={nowMs}
              kindLabel={sub === 'all' ? (isQuizItem(r.item) ? '퀴즈' : '과제') : undefined}
              onClick={() => onOpenAssignment(r.item)}
            />
          ) : (
            <LectureCard key={r.item.id} item={r.item} nowMs={nowMs} kindLabel={sub === 'all' ? '강의' : undefined} />
          )
        )
      )}
    </div>
  );
};

/** 과목 공지 목록: 최신 날짜순, 안 읽음만 거르기, 모두 읽음. 소식 탭과 과목 상세가 함께 쓴다 */
export const NoticeList: React.FC<{
  notices: NoticeItem[];
  readNoticeIds: Set<string>;
  query?: string;
  onOpenNotice: (n: NoticeItem) => void;
  onMarkAllRead: (ids: string[]) => void;
  /** 처음에 안 읽음만 보여 줄지 (새 공지 묶음 알림으로 열었을 때) */
  initialUnreadOnly?: boolean;
}> = ({ notices, readNoticeIds, query, onOpenNotice, onMarkAllRead, initialUnreadOnly }) => {
  const [unreadOnly, setUnreadOnly] = useState<'all' | 'unread'>(initialUnreadOnly ? 'unread' : 'all');
  const q = (query || '').trim();
  const sorted = useMemo(
    () => [...notices].sort((a, b) => parseNoticeDate(b.dateStr) - parseNoticeDate(a.dateStr)),
    [notices]
  );
  const unreadIds = sorted.filter(n => !readNoticeIds.has(n.id)).map(n => n.id);
  const shown = unreadOnly === 'unread' && !q ? sorted.filter(n => !readNoticeIds.has(n.id)) : sorted;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs px-0.5">
        {q ? (
          <span className="text-zinc-500 font-semibold">최신 날짜순</span>
        ) : (
          <Chips<"all" | "unread">
            label="읽음 거르기"
            options={[
              { id: 'all', label: '전체' },
              { id: 'unread', label: `안 읽음 ${unreadIds.length}` },
            ]}
            active={unreadOnly}
            onChange={setUnreadOnly}
          />
        )}
        <button
          onClick={() => onMarkAllRead(unreadIds)}
          disabled={unreadIds.length === 0}
          className="text-xs font-bold text-hs-700 dark:text-hs-200 bg-hs-100 dark:bg-hs-900 px-2 py-0.5 rounded-full flex items-center gap-1 active:scale-95 transition-all disabled:opacity-40"
        >
          <CheckCircle className="w-3 h-3" />
          모두 읽음
        </button>
      </div>
      {shown.length === 0 ? (
        <EmptyBox text={q ? '검색 결과가 없어요.' : unreadOnly === 'unread' ? '안 읽은 공지가 없어요.' : '공지사항이 없습니다.'} />
      ) : (
        shown.map(item => (
          <NoticeCard key={item.id} item={item} isRead={readNoticeIds.has(item.id)} onClick={() => onOpenNotice(item)} />
        ))
      )}
    </div>
  );
};

export const LMS_SUB_TABS: Array<{ id: LmsSubTab; label: string }> = [
  { id: 'all', label: '전체' },
  { id: 'assignments', label: '과제·퀴즈' },
  { id: 'lectures', label: '온라인 강의' },
  { id: 'notices', label: '과목 공지' },
  { id: 'school', label: '학교 공지' },
  { id: 'schedule', label: '일정' },
];

export const TODO_TABS: TodoSub[] = ['all', 'assignments', 'lectures'];
export const NEWS_TABS: NewsSub[] = ['notices', 'school', 'schedule'];

const SEARCH_PLACEHOLDER: Record<LmsSubTab, string> = {
  all: '과제·강의',
  assignments: '과제·강의',
  lectures: '과제·강의',
  notices: '공지',
  school: '학교 공지',
  schedule: '일정',
};

/** 할 일·소식 상단 바: 제목(또는 검색창) · 검색 · 새로고침 · 설정 · 하위 탭(둘 이상일 때) */
export const LmsHeader: React.FC<{
  title: string;
  tabs: LmsSubTab[];
  state: AppStateData;
  subTab: LmsSubTab;
  onSubTabChange: (sub: LmsSubTab) => void;
  readNoticeIds: Set<string>;
  query: string | null;
  onQueryChange: (q: string | null) => void;
  isSyncing: boolean;
  onSync: () => void;
  onOpenSettings: () => void;
}> = ({ title, tabs, state, subTab, onSubTabChange, readNoticeIds, query, onQueryChange, isSyncing, onSync, onOpenSettings }) => {
  const nowMs = useNow().getTime();
  const badgeFor = (id: LmsSubTab): number => {
    if (id === 'all') return badgeFor('assignments') + badgeFor('lectures');
    if (id === 'assignments') return state.assignments.filter(a => isActiveAssignment(a, nowMs)).length;
    if (id === 'lectures') return state.lectures.filter(l => isActiveLecture(l, nowMs)).length;
    if (id === 'notices') return state.notices.filter(n => !readNoticeIds.has(n.id)).length;
    return 0;
  };
  const syncLabel = state.lastSyncAt ? formatSyncTime(state.lastSyncAt, new Date(nowMs)) : state.lastSyncTime;

  return (
    <>
      {query !== null ? (
        <div className="flex items-center gap-2 min-h-[60px] py-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              type="text"
              enterKeyHint="search"
              aria-label={`${title} 검색어`}
              value={query}
              onChange={e => onQueryChange(e.target.value)}
              placeholder={`${SEARCH_PLACEHOLDER[subTab]} 제목이나 과목명`}
              className="w-full bg-zinc-100 dark:bg-zinc-800 rounded-xl pl-9 pr-9 py-2.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-hs-400"
            />
            {query.trim() && (
              <button
                onClick={() => onQueryChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400"
                aria-label="검색어 지우기"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            onClick={() => onQueryChange(null)}
            className="px-1 py-2 text-xs font-bold text-zinc-600 dark:text-zinc-300 whitespace-nowrap"
          >
            닫기
          </button>
        </div>
      ) : (
        <HeaderTitleRow title={title} subtitle={syncLabel ? `${syncLabel} 동기화` : undefined}>
          <HeaderIconButton label={`${title} 검색`} onClick={() => onQueryChange('')}>
            <Search className="w-5 h-5" />
          </HeaderIconButton>
          <HeaderIconButton label="LMS 새로고침" onClick={onSync} disabled={isSyncing}>
            <RotateCw className={`w-5 h-5 ${isSyncing ? 'animate-spin' : ''}`} />
          </HeaderIconButton>
          <HeaderIconButton label="설정" onClick={onOpenSettings}>
            <Settings className="w-5 h-5" />
          </HeaderIconButton>
        </HeaderTitleRow>
      )}
      {tabs.length > 1 && (
        <HeaderTabs
          tabs={LMS_SUB_TABS.filter(t => tabs.includes(t.id)).map(t => ({ ...t, badge: badgeFor(t.id) }))}
          active={subTab}
          onChange={onSubTabChange}
        />
      )}
    </>
  );
};

export const LmsView: React.FC<LmsViewProps> = ({
  state,
  tabs,
  subTab,
  onSubTabChange,
  readNoticeIds,
  onOpenAssignment,
  onOpenNotice,
  onMarkAllRead,
  query,
  initialUnreadOnly,
}) => {
  const q = (query || '').trim();
  // 과목 필터는 서브탭이 바뀔 때마다(다른 화면에서 이동해 온 경우 포함) "전체"로 초기화
  const [selectedSubject, setSelectedSubject] = useState('전체');
  useEffect(() => setSelectedSubject('전체'), [subTab]);

  const subjectList = useMemo(
    () => ['전체', ...Array.from(new Set(state.courses.map(c => c.course_nm)))],
    [state.courses]
  );
  const bySubject = <T extends { courseNm: string; title: string }>(items: T[]) =>
    (selectedSubject === '전체' ? items : items.filter(i => i.courseNm.includes(selectedSubject))).filter(
      i => !q || matchesQuery(i, q)
    );

  const assignments = bySubject(state.assignments);
  const lectures = bySubject(state.lectures);
  const notices = bySubject(state.notices);

  // 검색 중: 하위 탭별 결과 수 (다른 탭에 있는 결과로 바로 이동)
  const resultCounts: Record<LmsSubTab, number> = {
    all: assignments.length + lectures.length,
    assignments: assignments.length,
    lectures: lectures.length,
    notices: notices.length,
    school: 0,
    schedule: 0,
  };

  return (
    <div className="space-y-3.5">
      {/* 검색 중: 하위 탭별 결과 수 (하위 탭이 둘 이상일 때) */}
      {q && tabs.filter(t => t !== 'school' && t !== 'schedule').length > 1 && (
        <div className="flex flex-wrap gap-1.5 px-0.5">
          {/* 학교 공지·일정은 이 화면이 그리지 않아 결과 수를 모르므로 뺌 */}
          {LMS_SUB_TABS.filter(t => tabs.includes(t.id) && t.id !== 'school' && t.id !== 'schedule').map(t => (
            <button
              key={t.id}
              onClick={() => onSubTabChange(t.id)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                subTab === t.id
                  ? 'bg-hs-700 dark:bg-hs-500 text-white'
                  : resultCounts[t.id] > 0
                  ? 'bg-hs-50 dark:bg-hs-950/60 text-hs-700 dark:text-hs-300'
                  : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400'
              }`}
            >
              {t.label} {resultCounts[t.id]}
            </button>
          ))}
        </div>
      )}

      <SubjectFilter subjects={subjectList} selectedSubject={selectedSubject} onSelectSubject={setSelectedSubject} />

      {subTab === 'notices' ? (
        <NoticeList
          notices={notices}
          readNoticeIds={readNoticeIds}
          query={q}
          onOpenNotice={onOpenNotice}
          onMarkAllRead={onMarkAllRead}
          initialUnreadOnly={initialUnreadOnly}
        />
      ) : (
        <TodoList
          assignments={assignments}
          lectures={lectures}
          sub={subTab as TodoSub}
          query={q}
          onOpenAssignment={onOpenAssignment}
          notSynced={state.courses.length === 0}
        />
      )}
    </div>
  );
};
