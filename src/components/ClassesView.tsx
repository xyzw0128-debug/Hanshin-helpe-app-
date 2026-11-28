import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, RotateCw, Search, Settings } from 'lucide-react';
import { AcademicData, AppStateData, AssignmentItem, Course, NoticeItem } from '../types';
import { HeaderIconButton, HeaderTabs, HeaderTitleRow } from './TabHeader';
import { EmptyBox, NoticeList, TodoList } from './LmsView';
import { hasAcademicData } from './AcademicHub';
import { isActiveAssignment, isActiveLecture } from '../utils/lmsItems';
import { formatSyncTime } from '../utils/date';
import { useNow } from '../hooks/useNow';
import type { ClassesSub } from '../utils/navHistory';

/** 과목 상세의 하위 화면 */
export type CourseTab = 'todo' | 'notices';

export const CLASSES_SECTIONS: Array<{ id: ClassesSub; label: string }> = [
  { id: 'timetable', label: '시간표' },
  { id: 'courses', label: '과목' },
];

export const COURSE_TABS: Array<{ id: CourseTab; label: string }> = [
  { id: 'todo', label: '할 일' },
  { id: 'notices', label: '공지' },
];

/** 과목별로 묶은 LMS 항목 (항목의 courseId = 과목의 course_id) */
function itemsOf(state: AppStateData, courseId: string) {
  return {
    assignments: state.assignments.filter(a => a.courseId === courseId),
    lectures: state.lectures.filter(l => l.courseId === courseId),
    notices: state.notices.filter(n => n.courseId === courseId),
  };
}

/**
 * 수업 상단 바. 과목 상세를 열었으면 [‹ 과목명] + [할 일 | 공지],
 * 아니면 제목 · 갱신 시각 · 새로고침(시간표 = 종합정보, 과목 = LMS) · 설정 + [시간표 | 과목]
 */
export const ClassesHeader: React.FC<{
  state: AppStateData;
  section: ClassesSub;
  onSectionChange: (s: ClassesSub) => void;
  course: Course | null;
  courseId: string | null;
  courseTab: CourseTab;
  onCourseTabChange: (t: CourseTab) => void;
  onCloseCourse: () => void;
  isAcademicLoading: boolean;
  onRefreshAcademic: () => void;
  isSyncing: boolean;
  onSync: () => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  readNoticeIds: Set<string>;
}> = props => {
  const { state, section, courseId, course } = props;
  const nowMs = useNow().getTime();

  if (courseId && section === 'courses') {
    const unread = state.notices.filter(n => n.courseId === courseId && !props.readNoticeIds.has(n.id)).length;
    return (
      <>
        <div className="flex items-center gap-1 min-h-[60px] py-2 -ml-2">
          <button onClick={props.onCloseCourse} aria-label="과목 목록으로" className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-black text-zinc-900 dark:text-white tracking-tight truncate">
              {course?.course_nm || '과목'}
            </h1>
            {course?.prof_nm && (
              <p className="text-[11px] leading-4 font-semibold text-zinc-500 dark:text-zinc-400 truncate">{course.prof_nm}</p>
            )}
          </div>
          <HeaderIconButton label="통합 검색" onClick={props.onOpenSearch}>
            <Search className="w-5 h-5" />
          </HeaderIconButton>
          <HeaderIconButton label="설정" onClick={props.onOpenSettings}>
            <Settings className="w-5 h-5" />
          </HeaderIconButton>
        </div>
        <HeaderTabs
          tabs={COURSE_TABS.map(t => ({ ...t, badge: t.id === 'notices' ? unread : undefined }))}
          active={props.courseTab}
          onChange={props.onCourseTabChange}
        />
      </>
    );
  }

  const isTimetable = section === 'timetable';
  const academic: AcademicData | undefined = state.academicData;
  const subtitle = isTimetable
    ? hasAcademicData(academic)
      ? `최종 갱신 ${academic.lastUpdated || '-'}`
      : undefined
    : state.lastSyncAt
    ? `${formatSyncTime(state.lastSyncAt, new Date(nowMs))} 동기화`
    : state.lastSyncTime || undefined;
  return (
    <>
      <HeaderTitleRow title="수업" subtitle={subtitle}>
        <HeaderIconButton label="통합 검색" onClick={props.onOpenSearch}>
          <Search className="w-5 h-5" />
        </HeaderIconButton>
        {isTimetable ? (
          <HeaderIconButton label="시간표 새로고침" onClick={props.onRefreshAcademic} disabled={props.isAcademicLoading}>
            <RefreshCw className={`w-5 h-5 ${props.isAcademicLoading ? 'animate-spin' : ''}`} />
          </HeaderIconButton>
        ) : (
          <HeaderIconButton label="LMS 새로고침" onClick={props.onSync} disabled={props.isSyncing}>
            <RotateCw className={`w-5 h-5 ${props.isSyncing ? 'animate-spin' : ''}`} />
          </HeaderIconButton>
        )}
        <HeaderIconButton label="설정" onClick={props.onOpenSettings}>
          <Settings className="w-5 h-5" />
        </HeaderIconButton>
      </HeaderTitleRow>
      <HeaderTabs tabs={CLASSES_SECTIONS} active={section} onChange={props.onSectionChange} />
    </>
  );
};

/** 수업 > 과목: 수강 과목 목록 (과목명 · 교수 · 남은 할 일 · 안 읽은 공지) */
export const CourseList: React.FC<{
  state: AppStateData;
  readNoticeIds: Set<string>;
  onOpenCourse: (courseId: string) => void;
}> = ({ state, readNoticeIds, onOpenCourse }) => {
  const nowMs = useNow().getTime();
  const rows = useMemo(
    () =>
      state.courses.map(c => {
        const { assignments, lectures, notices } = itemsOf(state, c.course_id);
        return {
          course: c,
          pending:
            assignments.filter(a => isActiveAssignment(a, nowMs)).length +
            lectures.filter(l => isActiveLecture(l, nowMs)).length,
          unread: notices.filter(n => !readNoticeIds.has(n.id)).length,
        };
      }),
    [state, readNoticeIds, nowMs]
  );

  if (rows.length === 0) return <EmptyBox text="LMS 동기화를 진행해주세요." />;
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
      {rows.map(({ course, pending, unread }) => (
        <button
          key={`${course.course_id}_${course.class_no}`}
          onClick={() => onOpenCourse(course.course_id)}
          className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-zinc-50 dark:active:bg-zinc-800/60"
        >
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-zinc-900 dark:text-white leading-snug break-keep">{course.course_nm}</div>
            <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mt-0.5 flex gap-2">
              {course.prof_nm && <span>{course.prof_nm}</span>}
              {pending > 0 && <span className="text-red-600 dark:text-red-400">할 일 {pending}</span>}
              {unread > 0 && <span className="text-hs-700 dark:text-hs-300">안 읽은 공지 {unread}</span>}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-400 flex-shrink-0" />
        </button>
      ))}
    </div>
  );
};

/** 과목 상세: 그 과목의 할 일(과제·퀴즈·강의 섞어서) 또는 공지 */
export const CourseDetail: React.FC<{
  state: AppStateData;
  courseId: string;
  tab: CourseTab;
  readNoticeIds: Set<string>;
  onOpenAssignment: (a: AssignmentItem) => void;
  onOpenNotice: (n: NoticeItem) => void;
  onMarkAllRead: (ids: string[]) => void;
}> = ({ state, courseId, tab, readNoticeIds, onOpenAssignment, onOpenNotice, onMarkAllRead }) => {
  const exists = state.courses.some(c => c.course_id === courseId);
  const { assignments, lectures, notices } = useMemo(() => itemsOf(state, courseId), [state, courseId]);
  if (!exists) return <EmptyBox text="과목을 찾을 수 없어요. 이번 학기 수강 목록에서 빠졌을 수 있어요." />;
  return tab === 'todo' ? (
    <TodoList assignments={assignments} lectures={lectures} sub="all" onOpenAssignment={onOpenAssignment} />
  ) : (
    <NoticeList notices={notices} readNoticeIds={readNoticeIds} onOpenNotice={onOpenNotice} onMarkAllRead={onMarkAllRead} />
  );
};
