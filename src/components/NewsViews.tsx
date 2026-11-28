import React, { useMemo, useState } from 'react';
import { Bell, BellOff, CalendarPlus, ChevronDown, ExternalLink, Pin, X } from 'lucide-react';
import { AcademicEvent, ApplicationPeriod, HomepageData, HomepageNotice } from '../types';
import { HOMEPAGE_BOARDS, scheduleDeadlineMs } from '../services/homepageScraper';
import { duplicatesHomepageEvent, periodDays, periodDeadlineMs, MAX_ALERT_PERIOD_DAYS } from '../utils/applicationPeriods';
import { addDeadlineToCalendar, openExternal } from '../services/appShell';
import { useBackHandler } from '../services/backNav';
import { useNow } from '../hooks/useNow';
import { Chips, EmptyBox, matchesQuery } from './LmsView';

// ---------- 소식 > 학교 공지 (홈페이지 게시판) ----------

const boardName = (id: string) => HOMEPAGE_BOARDS.find(b => b.id === id)?.name || '학교';

/** 여러 게시판 공지를 한 목록으로: 고정 공지는 맨 위에 한 번만, 나머지는 최신순 */
export function mergeSchoolNotices(homepage: HomepageData | undefined, boardId: string | 'all'): HomepageNotice[] {
  const seen = new Set<string>();
  const all: HomepageNotice[] = [];
  for (const b of HOMEPAGE_BOARDS) {
    if (boardId !== 'all' && b.id !== boardId) continue;
    for (const n of homepage?.notices?.[b.id] || []) {
      const key = `${n.boardId}_${n.artclNo}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(n);
    }
  }
  const date = (n: HomepageNotice) => (n.dateStr || '').replace(/\D/g, '');
  return all.sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : date(b).localeCompare(date(a))));
}

export const SchoolNoticeList: React.FC<{
  homepage?: HomepageData;
  board: string | 'all';
  onBoardChange: (b: string | 'all') => void;
  query?: string;
  /** 새 글 알림을 켠 게시판 (기본 없음) */
  alertBoards: string[];
  onToggleAlert: (boardId: string, on: boolean) => void;
}> = ({ homepage, board, onBoardChange, query, alertBoards, onToggleAlert }) => {
  const q = (query || '').trim();
  const list = useMemo(() => mergeSchoolNotices(homepage, board), [homepage, board]);
  const shown = q ? list.filter(n => matchesQuery({ title: n.title, courseNm: boardName(n.boardId) }, q)) : list;
  const loaded = !!homepage?.noticesFetchedAt;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto no-scrollbar -mx-4 px-4">
        <Chips<string>
          label="게시판"
          options={[{ id: 'all', label: '전체' }, ...HOMEPAGE_BOARDS.map(b => ({ id: b.id, label: b.name }))]}
          active={board}
          onChange={onBoardChange}
        />
      </div>
      {/* 게시판별 새 글 알림 (기본 꺼짐, docs/ia-redesign.md 결정 5) */}
      {board === 'all' ? (
        <p className="px-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
          새 글 알림:{' '}
          {alertBoards.length === 0
            ? '꺼져 있어요. 게시판을 고르면 켤 수 있어요'
            : HOMEPAGE_BOARDS.filter(b => alertBoards.includes(b.id)).map(b => b.name).join(', ') + ' 게시판'}
        </p>
      ) : (
        <button
          onClick={() => onToggleAlert(board, !alertBoards.includes(board))}
          aria-pressed={alertBoards.includes(board)}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold ${
            alertBoards.includes(board)
              ? 'bg-hs-50 dark:bg-hs-950/60 text-hs-700 dark:text-hs-300'
              : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400'
          }`}
        >
          {alertBoards.includes(board) ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
          {boardName(board)} 게시판 새 글 알림 {alertBoards.includes(board) ? '켜짐' : '꺼짐'}
          <span className="ml-auto font-semibold opacity-70">눌러서 {alertBoards.includes(board) ? '끄기' : '켜기'}</span>
        </button>
      )}
      {shown.length === 0 ? (
        <EmptyBox text={q ? '검색 결과가 없어요.' : loaded ? '공지가 없어요.' : '학교 공지를 아직 불러오지 않았어요. 위에서 당겨 새로고침해 주세요.'} />
      ) : (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {shown.map(n => (
            <button
              key={`${n.boardId}_${n.artclNo}`}
              onClick={() => openExternal(n.url)}
              className="w-full px-4 py-3 text-left active:bg-zinc-50 dark:active:bg-zinc-800/60"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                {n.pinned && <Pin className="w-3 h-3 text-hs-700 dark:text-hs-300" />}
                <span className="text-hs-700 dark:text-hs-300 font-bold">{boardName(n.boardId)}</span>
                <span>{n.dateStr}</span>
                {n.author && <span className="truncate">· {n.author}</span>}
                <ExternalLink className="w-3 h-3 ml-auto flex-shrink-0 opacity-60" />
              </div>
              <div className="text-sm font-bold text-zinc-900 dark:text-white leading-snug mt-0.5 break-keep">{n.title}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ---------- 소식 > 일정 (학사일정 + 종합정보 신청 기간) ----------

export interface ScheduleItem {
  /** 알림 itemId와 같은 체계: 학사일정 hp_schedule_<id>, 신청 기간 hs_period_<id> */
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  source: 'homepage' | 'hsctis';
  /** 마감 시각(종료일 18:00, 시간 정보가 없어서) */
  deadlineMs: number;
  /** 60일 넘게 열려 있거나 상시인 기간 → 목록에서 접어 둠 */
  long: boolean;
  rawDate?: string;
}

const todayIso = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 학사일정과 신청 기간을 한 목록으로. 홈페이지 일정과 겹치는 신청 기간은 뺌 */
export function buildScheduleItems(homepage: HomepageData | undefined, periods: ApplicationPeriod[] | undefined): ScheduleItem[] {
  const events: AcademicEvent[] = [];
  const seen = new Set<string>();
  for (const list of Object.values(homepage?.schedules || {})) {
    for (const e of list) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      events.push(e);
    }
  }
  const items: ScheduleItem[] = events.filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.startDate || '') && /^\d{4}-\d{2}-\d{2}$/.test(e.endDate || '')).map(e => ({
    id: `hp_schedule_${e.id}`,
    title: e.title,
    startDate: e.startDate,
    endDate: e.endDate,
    source: 'homepage',
    deadlineMs: scheduleDeadlineMs(e),
    long: false,
    rawDate: e.rawDate,
  }));
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  const seenPeriods = new Set<string>();
  for (const p of periods || []) {
    // 같은 id가 두 번 오거나 날짜 형식이 이상한 행은 뺌 (목록 key 충돌·NaN 날짜 방지)
    if (seenPeriods.has(p.id) || !isoRe.test(p.startDate) || !isoRe.test(p.endDate)) continue;
    seenPeriods.add(p.id);
    if (duplicatesHomepageEvent(p, events)) continue;
    items.push({
      // 마감 알림(buildPeriodReminderItems)의 itemId와 같은 hs_period_ 접두어 → 알림으로 열 때 찾을 수 있게
      id: `hs_period_${p.id}`,
      title: p.name,
      startDate: p.startDate,
      endDate: p.endDate,
      source: 'hsctis',
      deadlineMs: periodDeadlineMs(p),
      long: p.always || periodDays(p) > MAX_ALERT_PERIOD_DAYS,
    });
  }
  return items;
}

/** 진행 중(시작~종료 사이) / 예정 / 지난 묶음. 진행 중·예정은 마감 빠른 순, 지난 것은 최근 순 */
export function groupSchedule(items: ScheduleItem[], nowMs: number) {
  const today = todayIso(nowMs);
  const ongoing = items.filter(i => i.startDate <= today && today <= i.endDate);
  const upcoming = items.filter(i => i.startDate > today);
  const past = items.filter(i => i.endDate < today);
  const byStart = (a: ScheduleItem, b: ScheduleItem) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate);
  return {
    ongoing: ongoing.sort((a, b) => a.endDate.localeCompare(b.endDate)),
    upcoming: upcoming.sort(byStart),
    past: past.sort((a, b) => b.endDate.localeCompare(a.endDate)),
  };
}

const md = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${Number(m)}.${Number(d)}`;
};
export const formatRange = (i: ScheduleItem) => (i.startDate === i.endDate ? md(i.startDate) : `${md(i.startDate)} ~ ${md(i.endDate)}`);

const ScheduleRow: React.FC<{ item: ScheduleItem; onOpen: (i: ScheduleItem) => void }> = ({ item, onOpen }) => (
  <button onClick={() => onOpen(item)} className="w-full px-4 py-3 text-left flex items-center gap-3 active:bg-zinc-50 dark:active:bg-zinc-800/60">
    <div className="flex-1 min-w-0">
      <div className="text-sm font-bold text-zinc-900 dark:text-white leading-snug break-keep">{item.title}</div>
      <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mt-0.5">
        {formatRange(item)} · {item.source === 'homepage' ? '학사일정' : '종합정보'}
      </div>
    </div>
  </button>
);

const Group: React.FC<{ title: string; items: ScheduleItem[]; onOpen: (i: ScheduleItem) => void; collapsible?: boolean }> = ({
  title,
  items,
  onOpen,
  collapsible,
}) => {
  const [open, setOpen] = useState(!collapsible);
  if (items.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <button
        onClick={() => collapsible && setOpen(!open)}
        className="w-full flex items-center justify-between px-1 text-xs font-black text-zinc-600 dark:text-zinc-300"
      >
        <span>
          {title} {items.length}
        </span>
        {collapsible && <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {open && (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
          {items.map(i => (
            <ScheduleRow key={i.id} item={i} onOpen={onOpen} />
          ))}
        </div>
      )}
    </div>
  );
};

export const ScheduleList: React.FC<{
  items: ScheduleItem[];
  query?: string;
  onOpen: (i: ScheduleItem) => void;
}> = ({ items, query, onOpen }) => {
  const nowMs = useNow().getTime();
  const q = (query || '').trim();
  const filtered = q ? items.filter(i => matchesQuery({ title: i.title, courseNm: '' }, q)) : items;
  const g = groupSchedule(filtered, nowMs);
  // 지난 일정은 최근 60일만
  const pastCut = todayIso(nowMs - 60 * 24 * 60 * 60 * 1000);
  const past = g.past.filter(i => i.endDate >= pastCut);
  const longOnes = [...g.ongoing, ...g.upcoming].filter(i => i.long);
  if (filtered.length === 0 || g.ongoing.length + g.upcoming.length + past.length === 0) {
    return <EmptyBox text={q ? '검색 결과가 없어요.' : '일정을 아직 불러오지 않았어요. 학사일정은 LMS 새로고침, 신청 기간은 학사 새로고침 때 받아요.'} />;
  }
  return (
    <div className="space-y-4">
      <Group title="진행 중" items={g.ongoing.filter(i => !i.long)} onOpen={onOpen} />
      <Group title="예정" items={g.upcoming.filter(i => !i.long)} onOpen={onOpen} />
      <Group title="오래 열려 있는 기간" items={longOnes} onOpen={onOpen} collapsible />
      <Group title="지난 일정 (60일)" items={past} onOpen={onOpen} collapsible />
    </div>
  );
};

/** 일정 상세 시트: 기간 · D-day · 캘린더 추가 (열림·마감 알림 토글은 5단계) */
export const ScheduleSheet: React.FC<{ item: ScheduleItem | null; onClose: () => void; children?: React.ReactNode }> = ({
  item,
  onClose,
  children,
}) => {
  const nowMs = useNow().getTime();
  useBackHandler(!!item, onClose);
  if (!item) return null;
  const today = todayIso(nowMs);
  // 마감(종료일 18시)이 지났으면 지난 일정으로 (종료일 저녁에 "마감까지 오늘"이 남지 않게)
  const closed = item.deadlineMs <= nowMs;
  const status = closed ? '지난 일정' : item.startDate > today ? '예정' : '진행 중';
  // 남은 날은 시각 차이가 아니라 달력 날짜 차이 (종료일 당일 = 오늘)
  const [ey, em, ed] = item.endDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const daysLeft = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td)) / (24 * 60 * 60 * 1000));
  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div role="dialog" aria-label={item.title} className="relative bg-white dark:bg-zinc-900 rounded-t-3xl p-5 pb-8 space-y-4 shadow-2xl">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-bold text-hs-700 dark:text-hs-300">
              {item.source === 'homepage' ? '학사일정' : '종합정보 신청·조회 기간'} · {status}
            </div>
            <h3 className="text-base font-black text-zinc-900 dark:text-white leading-snug mt-0.5 break-keep">{item.title}</h3>
          </div>
          <button onClick={onClose} aria-label="닫기" className="p-1 text-zinc-400">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="text-sm text-zinc-700 dark:text-zinc-200 space-y-1">
          <div>
            기간 <b>{item.startDate === item.endDate ? item.startDate : `${item.startDate} ~ ${item.endDate}`}</b>
          </div>
          {!closed && (
            <div className="text-xs text-zinc-500">
              {daysLeft <= 0 ? '오늘 18시 마감' : `마감까지 ${daysLeft}일`} (시간 정보가 없어 종료일 18시 기준)
            </div>
          )}
          {item.source === 'hsctis' && <div className="text-xs text-zinc-500">신청은 종합정보시스템에서 해요.</div>}
        </div>
        {children}
        {!closed && (
          <button
            onClick={() =>
              addDeadlineToCalendar({ title: item.title, courseNm: '학사일정', deadlineMs: item.deadlineMs, deadlineStr: item.endDate }).catch(e =>
                alert(e?.message || '캘린더를 열 수 없습니다.')
              )
            }
            className="w-full py-3 rounded-2xl bg-hs-700 dark:bg-hs-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <CalendarPlus className="w-4 h-4" /> 캘린더에 마감 추가
          </button>
        )}
      </div>
    </div>
  );
};
