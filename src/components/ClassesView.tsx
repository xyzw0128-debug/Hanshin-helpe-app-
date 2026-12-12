import React, { useMemo } from 'react';
import { ArrowLeft, RefreshCw, Search, Settings } from 'lucide-react';
import { AppStateData, AssignmentItem, Course, LectureItem, NoticeItem } from '../types';
import { HeaderIconButton, HeaderTitleRow } from './TabHeader';
import { matchCourse } from '../utils/courseMatch';
import { mergeDayTimetable } from '../utils/timetable';
import { openExternal } from '../services/appShell';
import { LMS_BASE } from '../services/lmsAuth';
import { CourseNotices, LinkRow } from './NewsInbox';
import { TodoAgenda } from './TodoAgenda';
import { lectureAttendance } from '../utils/lectureAttendance';
import { useNow } from '../hooks/useNow';
import { Card, EmptyBox, Section } from './ui';

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

/** 수업 상단 바. 과목 상세를 열었으면 [‹ 과목명], 아니면 [수업] + 시간표 새로고침(종합정보) */
export const ClassesHeader: React.FC<{
  course: Course | null;
  courseId: string | null;
  onCloseCourse: () => void;
  isAcademicLoading: boolean;
  onRefreshAcademic: () => void;
  isSyncing: boolean;
  onSync: () => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
}> = p => {
  const common = (
    <>
      {p.courseId ? (
        <HeaderIconButton label="LMS 새로고침" onClick={p.onSync} disabled={p.isSyncing}>
          <RefreshCw className={`w-5 h-5 ${p.isSyncing ? 'animate-spin' : ''}`} />
        </HeaderIconButton>
      ) : (
        <HeaderIconButton label="시간표 새로고침" onClick={p.onRefreshAcademic} disabled={p.isAcademicLoading}>
          <RefreshCw className={`w-5 h-5 ${p.isAcademicLoading ? 'animate-spin' : ''}`} />
        </HeaderIconButton>
      )}
      <HeaderIconButton label="통합 검색" onClick={p.onOpenSearch}>
        <Search className="w-5 h-5" />
      </HeaderIconButton>
      {!p.courseId && (
        <HeaderIconButton label="설정" onClick={p.onOpenSettings}>
          <Settings className="w-5 h-5" />
        </HeaderIconButton>
      )}
    </>
  );
  if (!p.courseId) return <HeaderTitleRow title="수업">{common}</HeaderTitleRow>;
  return (
    <div className="flex items-center min-h-14 py-1 -ml-4">
      <HeaderIconButton label="시간표로" onClick={p.onCloseCourse}>
        <ArrowLeft className="w-6 h-6" />
      </HeaderIconButton>
      <h1 className="flex-1 min-w-0 text-title-l text-on-surface truncate">{p.course?.course_nm || '과목'}</h1>
      <div className="flex items-center -mr-1.5">{common}</div>
    </div>
  );
};

/** 온라인 강의 출석: LMS 진도 100%를 들음으로 센 요약. 온라인 강의가 있는 과목에만 붙임 */
const OnlineAttendance: React.FC<{ lectures: LectureItem[] }> = ({ lectures }) => {
  const nowMs = useNow().getTime();
  const a = useMemo(() => lectureAttendance(lectures, nowMs), [lectures, nowMs]);
  const cell = (label: string, n: number, tone?: string) => (
    <div className="flex-1 py-3 text-center">
      <p className={`text-num ${tone || 'text-on-surface'}`}>{n}</p>
      <p className="text-body-s text-on-surface-muted">{label}</p>
    </div>
  );
  return (
    <Section title="온라인 출석" note={a.rate === null ? undefined : `마감 지난 강의 ${a.rate}% 들음`}>
      <div className="bg-surface-container border border-outline-variant rounded-card">
        <div className="flex divide-x divide-outline-variant">
          {cell('들음', a.attended)}
          {cell('놓침', a.missed, a.missed > 0 ? 'text-urgent' : undefined)}
          {cell('남음', a.remaining)}
        </div>
        <p className="px-4 py-2.5 border-t border-outline-variant text-body-s text-on-surface-muted break-keep">
          LMS 학습 진도가 100%인 강의를 들음으로 셌어요. 실제 출석 인정은 교수님 출석부와 다를 수 있어요.
        </p>
      </div>
    </Section>
  );
};

/** 과목 상세 한 장: 시간·강의실 → 온라인 출석 → 할 일 → 공지 → 자료실 */
export const CourseDetail: React.FC<{
  state: AppStateData;
  courseId: string;
  readNoticeIds: Set<string>;
  colors: Map<string, number>;
  onOpenAssignment: (a: AssignmentItem) => void;
  onOpenNotice: (n: NoticeItem) => void;
}> = ({ state, courseId, readNoticeIds, colors, onOpenAssignment, onOpenNotice }) => {
  const course = state.courses.find(c => c.course_id === courseId);
  const slots = useMemo(() => {
    const mine = (state.academicData?.timetable || []).filter(t => !t.unscheduled && matchCourse(t, state.courses)?.course_id === courseId);
    return [1, 2, 3, 4, 5, 6].flatMap(d => mergeDayTimetable(mine.filter(t => t.dayOfWeek === d)));
  }, [state.academicData?.timetable, state.courses, courseId]);
  const courseLectures = useMemo(() => state.lectures.filter(l => l.courseId === courseId), [state.lectures, courseId]);
  if (!course) return <EmptyBox text="과목을 찾을 수 없어요. 이번 학기 수강 목록에서 빠졌을 수 있어요." />;
  const materials = (state.materials || []).filter(m => m.courseId === courseId);
  return (
    <div className="space-y-3">
      <div className="px-4 py-3 bg-surface-container border border-outline-variant rounded-card text-body-l text-on-surface">
        {course.prof_nm && <p>{course.prof_nm}</p>}
        {slots.length > 0 ? (
          slots.map(s => (
            <p key={s.id}>
              {DAY_NAMES[s.dayOfWeek]} {s.startTime}~{s.endTime}
              {s.classroom ? `, ${s.classroom}` : ''}
            </p>
          ))
        ) : (
          <p className="text-on-surface-muted">시간표와 이어진 시간이 없어요</p>
        )}
      </div>
      {courseLectures.length > 0 && <OnlineAttendance lectures={courseLectures} />}
      <Section title="할 일">
        <TodoAgenda
          compact
          assignments={state.assignments.filter(a => a.courseId === courseId)}
          lectures={courseLectures}
          colors={colors}
          onOpenAssignment={onOpenAssignment}
        />
      </Section>
      <Section title="공지">
        <CourseNotices notices={state.notices.filter(n => n.courseId === courseId)} readIds={readNoticeIds} onOpen={onOpenNotice} />
      </Section>
      <Section title="자료실">
        {materials.length > 0 ? (
          <Card>
            {materials.map(m => (
              <LinkRow key={m.id} title={m.title} note="파일은 LMS에서 받아요" onClick={() => openExternal(LMS_BASE)} />
            ))}
          </Card>
        ) : (
          <EmptyBox text="올라온 자료가 없어요." />
        )}
      </Section>
    </div>
  );
};
