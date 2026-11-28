import React, { useMemo } from 'react';
import {
  RotateCw,
  Clock,
  MapPin,
  CalendarX,
  ChevronRight,
  FileText,
  PlayCircle,
  HelpCircle,
  CalendarDays,
  SlidersHorizontal,
  Settings,
  Search,
} from 'lucide-react';
import { AppStateData, AssignmentItem, HomeCardSetting, NoticeItem } from '../types';
import { CampusQuickHub } from './CampusQuickHub';
import { mergeDayTimetable, SUBJECT_PALETTE } from '../utils/timetable';
import { parseLectureDeadline, stripLectureProgress } from '../services/lmsScraper';
import { formatDeadlineBadge, formatSyncTime, formatTodayLabel, parseNoticeDate } from '../utils/date';
import { isActiveAssignment, isActiveLecture, isQuizItem } from '../utils/lmsItems';
import { useNow } from '../hooks/useNow';
import { HeaderIconButton, HeaderTitleRow } from './TabHeader';
import type { AcademicSub, TodoSub } from '../utils/navHistory';
import type { ScheduleItem } from '../utils/schedule';
import { formatRange } from './NewsViews';
import { launchCampusApp } from '../utils/campusLauncher';

export type HomeNavigateTarget =
  | { tab: 'todo'; sub: TodoSub }
  | { tab: 'news'; sub?: 'notices' | 'school' | 'schedule' }
  | { tab: 'classes' }
  | { tab: 'academics'; sub?: AcademicSub };

interface HomeViewProps {
  state: AppStateData;
  cards: HomeCardSetting[];
  readNoticeIds: Set<string>;
  onOpenAssignment: (a: AssignmentItem) => void;
  onOpenNotice: (n: NoticeItem) => void;
  onNavigate: (target: HomeNavigateTarget) => void;
  onEditHome: () => void;
  /** 알림을 켠 학교 일정 중 마감 전인 것 → 마감 임박에 '학교' 꼬리표로 섞음 (결정 1) */
  schoolDeadlines?: ScheduleItem[];
  /** 다가오는 학교 일정 (7일 안, 2개) */
  upcomingSchedule?: ScheduleItem[];
  onOpenSchedule?: (i: ScheduleItem) => void;
}

const cardClass =
  'bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-3.5 shadow-sm';

const CardTitle: React.FC<{ title: string; action?: { label: string; onClick: () => void } }> = ({ title, action }) => (
  <div className="flex items-center justify-between mb-2.5 px-0.5">
    <h3 className="text-xs font-black text-zinc-900 dark:text-zinc-100">{title}</h3>
    {action && (
      <button onClick={action.onClick} className="text-xs font-bold text-hs-700 dark:text-hs-300 flex items-center">
        {action.label}
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** 홈 상단 바: 인사 · 오늘 날짜 · 새로고침 · 설정 */
export const HomeHeader: React.FC<{
  displayName: string;
  lastSyncTime: string | null;
  /** 마지막 동기화 시각(ms). 오늘이 아니면 "어제 14:05"처럼 날짜를 붙여 보여 줌 */
  lastSyncAt?: number;
  isSyncing: boolean;
  onSync: () => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
}> = ({ displayName, lastSyncTime, lastSyncAt, isSyncing, onSync, onOpenSettings, onOpenSearch }) => {
  const now = useNow();
  return (
    <HeaderTitleRow title={`${displayName}님, 안녕하세요`} subtitle={formatTodayLabel(now)}>
      <button
        onClick={onSync}
        disabled={isSyncing}
        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-60"
        aria-label="LMS 새로고침"
      >
        <RotateCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
        {(lastSyncAt ? formatSyncTime(lastSyncAt, now) : lastSyncTime) || '동기화'}
      </button>
      <HeaderIconButton label="통합 검색" onClick={onOpenSearch}>
        <Search className="w-5 h-5" />
      </HeaderIconButton>
            <HeaderIconButton label="설정" onClick={onOpenSettings}>
        <Settings className="w-5 h-5" />
      </HeaderIconButton>
    </HeaderTitleRow>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  state,
  cards,
  readNoticeIds,
  onOpenAssignment,
  onOpenNotice,
  onNavigate,
  onEditHome,
  schoolDeadlines = [],
  upcomingSchedule = [],
  onOpenSchedule,
}) => {
  // 매 분 다시 그려 "n분 후"·마감 배지가 화면을 다시 열지 않아도 바뀌게 함
  const now = useNow();
  const nowMs = now.getTime();
  const today = now.getDay();

  // 오늘 수업 (토·일 포함 요일 기준, 시간 미지정 과목 제외)
  const todayClasses = useMemo(() => {
    const items = (state.academicData?.timetable || []).filter(t => !t.unscheduled && t.dayOfWeek === today);
    return mergeDayTimetable(items);
  }, [state.academicData?.timetable, today]);

  // 마감 임박: 과제·퀴즈 + 온라인 강의를 마감 순으로
  const deadlines = useMemo(() => {
    const t = nowMs;
    const list: Array<
      | { kind: 'assignment'; key: string; deadlineMs: number; item: AssignmentItem }
      | { kind: 'lecture'; key: string; deadlineMs: number; courseNm: string; title: string }
      | { kind: 'school'; key: string; deadlineMs: number; item: ScheduleItem }
    > = [];
    for (const i of schoolDeadlines) {
      if (i.deadlineMs > t) list.push({ kind: 'school', key: i.id, deadlineMs: i.deadlineMs, item: i });
    }
    for (const a of state.assignments) {
      if (isActiveAssignment(a, t) && a.deadlineDate) {
        list.push({ kind: 'assignment', key: a.id, deadlineMs: new Date(a.deadlineDate).getTime(), item: a });
      }
    }
    for (const l of state.lectures) {
      const ms = parseLectureDeadline(l.periodStr);
      if (isActiveLecture(l, t) && ms !== Infinity) {
        list.push({ kind: 'lecture', key: l.id, deadlineMs: ms, courseNm: l.courseNm, title: stripLectureProgress(l.title) });
      }
    }
    return list.sort((a, b) => a.deadlineMs - b.deadlineMs).slice(0, 5);
  }, [state.assignments, state.lectures, schoolDeadlines, nowMs]);

  const pendingAssignments = state.assignments.filter(a => isActiveAssignment(a, nowMs)).length;
  const pendingLectures = state.lectures.filter(l => isActiveLecture(l, nowMs)).length;
  const unreadNotices = state.notices.filter(n => !readNoticeIds.has(n.id)).length;

  // 안 읽은 과목 공지: 긴급 먼저, 그다음 최신순 3개
  const recentNotices = useMemo(
    () =>
      state.notices
        .filter(n => !readNoticeIds.has(n.id))
        .sort((a, b) => Number(!!b.isUrgent) - Number(!!a.isUrgent) || parseNoticeDate(b.dateStr) - parseNoticeDate(a.dateStr))
        .slice(0, 3),
    [state.notices, readNoticeIds]
  );
  const urgentNotice = state.notices.find(n => n.isUrgent);
  const quickHubOn = cards.some(c => c.id === 'quickHub' && c.enabled);

  const renderCard = (id: HomeCardSetting['id']) => {
    switch (id) {
      case 'todayClasses': {
        const nowMin = minutesOfDay(now);
        const nextIdx = todayClasses.findIndex(c => c.endMinutes > nowMin);
        return (
          <div key={id} className={cardClass}>
            <CardTitle title="오늘 수업" action={{ label: '시간표', onClick: () => onNavigate({ tab: 'classes' }) }} />
            {/* 퀵허브 카드를 꺼 두어도 전자출결은 바로 열 수 있게 (오늘 수업이 있는 날만) */}
            {!quickHubOn && todayClasses.length > 0 && (
              <button
                onClick={() => launchCampusApp('attendance').catch(e => console.warn('Campus app launch failed', e))}
                className="w-full mb-2 py-2 flex items-center justify-center gap-1.5 text-xs font-black text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 rounded-xl active:scale-[0.98]"
              >
                <MapPin className="w-3.5 h-3.5" /> 대면 전자출결
              </button>
            )}
            {!state.academicData ? (
              <button
                onClick={() => onNavigate({ tab: 'classes' })}
                className="w-full py-3 text-xs font-semibold text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-800/50 rounded-xl"
              >
                수업 탭에서 시간표를 불러오면 여기에 표시됩니다
              </button>
            ) : todayClasses.length === 0 ? (
              <div className="py-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <CalendarX className="w-4 h-4" /> 오늘은 수업이 없습니다
              </div>
            ) : (
              <div className="space-y-1.5">
                {todayClasses.map((c, idx) => {
                  const done = c.endMinutes <= nowMin;
                  const ongoing = c.startMinutes <= nowMin && nowMin < c.endMinutes;
                  const isNext = idx === nextIdx;
                  const color = SUBJECT_PALETTE[(c.colorIndex ?? 0) % SUBJECT_PALETTE.length].bg;
                  const minsLeft = c.startMinutes - nowMin;
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center gap-2.5 p-2 rounded-xl ${
                        isNext ? 'bg-hs-50 dark:bg-hs-950/50' : ''
                      } ${done ? 'opacity-50' : ''}`}
                    >
                      <span className="w-1 self-stretch rounded-full" style={{ backgroundColor: color }} />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">{c.subjectNm}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                          <span className="flex items-center gap-0.5">
                            <Clock className="w-3 h-3" />
                            {c.startTime}–{c.endTime}
                          </span>
                          {c.classroom && (
                            <span className="flex items-center gap-0.5">
                              <MapPin className="w-3 h-3" />
                              {c.classroom}
                            </span>
                          )}
                        </div>
                      </div>
                      {isNext && (
                        <span className="text-[11px] font-black text-hs-700 dark:text-hs-300 whitespace-nowrap">
                          {ongoing
                            ? '수업 중'
                            : minsLeft >= 60
                            ? `${Math.floor(minsLeft / 60)}시간 ${minsLeft % 60}분 후`
                            : `${minsLeft}분 후`}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      case 'quickHub':
        return <CampusQuickHub key={id} />;

      case 'summaryChips': {
        const chips = [
          { label: '미제출 과제', value: pendingAssignments, color: 'text-red-600 dark:text-red-400', onClick: () => onNavigate({ tab: 'todo', sub: 'assignments' }) },
          { label: '미수강 강의', value: pendingLectures, color: 'text-amber-600 dark:text-amber-400', onClick: () => onNavigate({ tab: 'todo', sub: 'lectures' }) },
          { label: '안 읽은 공지', value: unreadNotices, color: 'text-hs-700 dark:text-hs-300', onClick: () => onNavigate({ tab: 'news' }) },
        ];
        return (
          <div key={id} className="grid grid-cols-3 gap-2">
            {chips.map(chip => (
              <button
                key={chip.label}
                onClick={chip.onClick}
                className="py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl shadow-sm active:scale-95 transition-transform"
              >
                <span className={`block text-lg font-black leading-tight ${chip.color}`}>{chip.value}</span>
                <span className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">{chip.label}</span>
              </button>
            ))}
          </div>
        );
      }

      case 'deadlines':
        return (
          <div key={id} className={cardClass}>
            <CardTitle title="마감 임박" action={{ label: '전체', onClick: () => onNavigate({ tab: 'todo', sub: 'all' }) }} />
            {deadlines.length === 0 ? (
              <div className="py-3 text-center text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                다가오는 마감이 없습니다
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {deadlines.map(d => {
                  const badge = formatDeadlineBadge(d.deadlineMs, now);
                  const isLecture = d.kind === 'lecture';
                  const quiz = d.kind === 'assignment' && isQuizItem(d.item);
                  const Icon = d.kind === 'school' ? CalendarDays : isLecture ? PlayCircle : quiz ? HelpCircle : FileText;
                  return (
                    <button
                      key={d.key}
                      onClick={() =>
                        d.kind === 'assignment'
                          ? onOpenAssignment(d.item)
                          : d.kind === 'school'
                          ? onOpenSchedule?.(d.item)
                          : onNavigate({ tab: 'todo', sub: 'lectures' })
                      }
                      className="w-full flex items-center gap-2.5 py-2 text-left"
                    >
                      <Icon className="w-4 h-4 flex-shrink-0 text-zinc-400" />
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-semibold text-hs-700 dark:text-hs-300 truncate">
                          {d.kind === 'school' ? (
                            <span className="px-1 py-px rounded bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 font-black">학교</span>
                          ) : d.kind === 'assignment' ? (
                            d.item.courseNm
                          ) : (
                            d.courseNm
                          )}
                        </div>
                        <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                          {d.kind === 'assignment' || d.kind === 'school' ? d.item.title : d.title}
                        </div>
                      </div>
                      <span
                        className={`flex-shrink-0 px-2 py-0.5 rounded-lg text-[11px] font-black ${
                          badge.urgent
                            ? 'bg-red-600 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {badge.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'recentNotices':
        return (
          <div key={id} className={cardClass}>
            <CardTitle title="안 읽은 과목 공지" action={{ label: '전체', onClick: () => onNavigate({ tab: 'news' }) }} />
            {recentNotices.length === 0 ? (
              <div className="py-3 text-center text-xs font-semibold text-zinc-500 dark:text-zinc-400">안 읽은 공지가 없어요</div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {recentNotices.map(n => {
                  const unread = !readNoticeIds.has(n.id);
                  return (
                    <button key={n.id} onClick={() => onOpenNotice(n)} className="w-full py-2 text-left">
                      <div className="text-[11px] font-semibold text-hs-700 dark:text-hs-300 truncate">{n.courseNm}</div>
                      <div
                        className={`text-xs truncate flex items-center gap-1.5 ${
                          unread ? 'font-bold text-zinc-900 dark:text-white' : 'font-medium text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {unread && <span className="w-1.5 h-1.5 rounded-full bg-hs-600 flex-shrink-0" />}
                        {n.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'upcomingSchedule':
        return (
          <div key={id} className={cardClass}>
            <CardTitle title="다가오는 학교 일정" action={{ label: '전체', onClick: () => onNavigate({ tab: 'news', sub: 'schedule' }) }} />
            {upcomingSchedule.length === 0 ? (
              <div className="py-3 text-center text-xs font-semibold text-zinc-500 dark:text-zinc-400">7일 안의 학교 일정이 없어요</div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {upcomingSchedule.map(i => (
                  <button key={i.id} onClick={() => onOpenSchedule?.(i)} className="w-full py-2 text-left flex items-center gap-2.5">
                    <CalendarDays className="w-4 h-4 flex-shrink-0 text-zinc-400" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">{formatRange(i)}</div>
                      <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">{i.title}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        );

      case 'urgentNotice':
        return urgentNotice ? (
          <button
            key={id}
            onClick={() => onOpenNotice(urgentNotice)}
            className="w-full text-left p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 rounded-2xl"
          >
            <div className="text-[11px] font-black text-red-600 dark:text-red-400">긴급 공지 · {urgentNotice.courseNm}</div>
            <div className="text-xs font-bold text-zinc-900 dark:text-white truncate mt-0.5">{urgentNotice.title}</div>
          </button>
        ) : null;

      default:
        return null;
    }
  };

  return (
    <div className="space-y-3.5">
      {cards.filter(c => c.enabled).map(c => renderCard(c.id))}

      <button
        onClick={onEditHome}
        className="w-full py-2.5 flex items-center justify-center gap-1.5 text-xs font-bold text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        홈 편집
      </button>
    </div>
  );
};
