import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, EyeOff, RefreshCw, Search, Settings } from 'lucide-react';
import { AcademicData } from '../types';
import { HeaderIconButton, HeaderTitleRow } from './TabHeader';
import { checkAcademicWarnings, findRetakeCandidates } from '../utils/gradeChecks';
import { buildStudentContext, reviewGraduation } from '../utils/graduationCheck';
import type { AcademicSub } from '../utils/navHistory';

/** 학사 정보를 불러온 적이 있는지 (성적·졸업 진단·시간표 중 하나라도) */
export const hasAcademicData = (academicData?: AcademicData | null): academicData is AcademicData =>
  !!academicData &&
  (!!academicData.gradeSummary || !!academicData.graduation || (academicData.timetable || []).length > 0);

/** 학사 하위 화면 이름 (허브 목록 순서, docs/ia-redesign.md 2.2) */
export const ACADEMIC_SCREENS: Array<{ id: Exclude<AcademicSub, 'hub'>; label: string }> = [
  { id: 'grades', label: '성적' },
  { id: 'check', label: '학업 점검' },
  { id: 'graduation', label: '졸업 진단' },
  { id: 'multiMajor', label: '다전공' },
  { id: 'record', label: '학적·휴복학' },
  { id: 'tuition', label: '등록금' },
  { id: 'scholarship', label: '장학금' },
  { id: 'rules', label: '학사 규정' },
];

/** 길게 누르면 잠깐 보여 주는 동안의 시간 */
const PEEK_MS = 3000;

/**
 * 가려진 값: hidden이면 •••, 길게 누르면 그 값만 3초 보여 줌 (docs/ia-redesign.md 6)
 */
export const Masked: React.FC<{ hidden: boolean; children: React.ReactNode }> = ({ hidden, children }) => {
  const [peek, setPeek] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout>>();
  const peekTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(
    () => () => {
      clearTimeout(pressTimer.current);
      clearTimeout(peekTimer.current);
    },
    []
  );
  useEffect(() => {
    if (!hidden) setPeek(false);
  }, [hidden]);
  // 앱을 벗어나면 엿보던 값도 바로 가림
  useEffect(() => {
    const onVis = () => document.hidden && setPeek(false);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const startPos = useRef({ x: 0, y: 0 });
  if (!hidden) return <>{children}</>;
  const start = (e: React.PointerEvent) => {
    startPos.current = { x: e.clientX, y: e.clientY };
    clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => {
      setPeek(true);
      clearTimeout(peekTimer.current);
      peekTimer.current = setTimeout(() => setPeek(false), PEEK_MS);
      // 길게 누른 뒤 손을 떼며 생기는 클릭은 바깥 줄(화면 이동 버튼)로 넘기지 않음.
      // 보여 준 값의 폭이 달라져 손가락이 이 글자 밖에 있어도 막히도록 창 전체에서 한 번 가로챔
      const swallow = (ev: Event) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 1000);
    }, 450);
  };
  const cancel = () => clearTimeout(pressTimer.current);
  // 손가락이 조금 떨리는 정도로는 취소하지 않고, 눈에 띄게 움직이면(스크롤) 취소
  const move = (e: React.PointerEvent) => {
    if (Math.abs(e.clientX - startPos.current.x) > 10 || Math.abs(e.clientY - startPos.current.y) > 10) cancel();
  };
  return (
    <span
      aria-label={peek ? undefined : '가려진 값, 길게 눌러 보기'}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onContextMenu={e => e.preventDefault()}
      className={peek ? undefined : 'select-none tracking-widest text-zinc-400'}
    >
      {peek ? children : '•••'}
    </span>
  );
};

/** 학사 상단 바: 허브면 제목·기준 시각, 하위 화면이면 ‹ 화면 이름. 새로고침 · 가리기(눈) · 설정 */
export const AcademicHubHeader: React.FC<{
  screen: AcademicSub;
  onBack: () => void;
  academicData?: AcademicData;
  isLoading: boolean;
  onRefresh: () => void;
  hidden: boolean;
  /** 가리기 설정이 꺼져 있으면 눈 아이콘 없음 */
  canHide: boolean;
  onToggleHidden: () => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
}> = ({ screen, onBack, academicData, isLoading, onRefresh, hidden, canHide, onToggleHidden, onOpenSettings, onOpenSearch }) => {
  const label = ACADEMIC_SCREENS.find(s => s.id === screen)?.label;
  const buttons = (
    <>
      <HeaderIconButton label="통합 검색" onClick={onOpenSearch}>
        <Search className="w-5 h-5" />
      </HeaderIconButton>
      {canHide && (
        <HeaderIconButton label={hidden ? '학사 정보 보기' : '학사 정보 가리기'} onClick={onToggleHidden} active={!hidden}>
          {hidden ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
        </HeaderIconButton>
      )}
      <HeaderIconButton label="학사 새로고침" onClick={onRefresh} disabled={isLoading}>
        <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
      </HeaderIconButton>
      <HeaderIconButton label="설정" onClick={onOpenSettings}>
        <Settings className="w-5 h-5" />
      </HeaderIconButton>
    </>
  );
  if (screen !== 'hub' && label) {
    return (
      <div className="flex items-center gap-1 min-h-[60px] py-2 -ml-2">
        <button onClick={onBack} aria-label="학사 목록으로" className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="flex-1 min-w-0 text-base font-black text-zinc-900 dark:text-white tracking-tight truncate">{label}</h1>
        <div className="flex items-center -mr-1.5">{buttons}</div>
      </div>
    );
  }
  return (
    <HeaderTitleRow
      title="학사"
      subtitle={hasAcademicData(academicData) ? `학사 정보 ${academicData.lastUpdated || '-'} 기준` : undefined}
    >
      {buttons}
    </HeaderTitleRow>
  );
};

interface CheckLine {
  text: React.ReactNode;
  to: Exclude<AcademicSub, 'hub'>;
  danger?: boolean;
}

/** 학사 허브: 점검 요약 카드(해당될 때만) + 하위 화면 목록(한 줄 요약값) */
export const AcademicHub: React.FC<{
  academicData?: AcademicData;
  studentNo?: string;
  hidden: boolean;
  isLoading: boolean;
  onRefresh: () => void;
  onOpen: (screen: Exclude<AcademicSub, 'hub'>) => void;
  /** 진행 중인 일정 제목 (학적·다전공 관련 신청 기간을 요약 카드에 띄움) */
  ongoingTitles?: string[];
}> = ({ academicData, studentNo, hidden, isLoading, onRefresh, onOpen, ongoingTitles = [] }) => {
  const grades = academicData?.gradeSummary;
  const record = academicData?.studentRecord;

  const { lines, summary } = useMemo(() => {
    const lines: CheckLine[] = [];
    // 학사경고·재수강은 줄이 있다는 것만으로도 민감 정보라 가리기 중에는 줄 자체를 빼고, 펼쳤을 때만 보여 줌
    if (!hidden) {
      const warn = checkAcademicWarnings(grades);
      if (warn.consecutive > 0) {
        lines.push({
          to: 'check',
          danger: true,
          text: warn.dismissalRisk ? '학사경고 받음 · 다음 학기에 또 받으면 제적' : `학사경고 받음 (연속 ${warn.consecutive}회)`,
        });
      }
      const retake = findRetakeCandidates(grades);
      if (retake.length > 0) lines.push({ to: 'check', text: `재수강 가능 ${retake.length}과목` });
    }
    // 학적·다전공과 관련된 신청 기간만 (신청 기간 자체는 민감 정보가 아님)
    if (ongoingTitles.some(t => /휴학|복학/.test(t))) lines.push({ to: 'record', text: '휴학·복학 신청 기간 진행 중' });
    if (ongoingTitles.some(t => /복수전공|부전공|다전공|융합전공|연계전공/.test(t))) lines.push({ to: 'multiMajor', text: '다전공 신청 기간 진행 중' });
    const review = reviewGraduation(academicData?.graduation, grades, record, buildStudentContext(studentNo, record));
    // 성적으로 취득학점을 계산하지 못했으면(성적 조회 실패 등) 학점 수치를 믿을 수 없어 보여 주지 않음
    const computed = !!review?.creditsComputed;
    if (review && computed) {
      const total = review.credits.find(c => c.key === 'total');
      const shortAreas = review.credits.filter(c => c.key !== 'total' && c.remaining > 0);
      const missing = review.missingCourses.length;
      const parts: React.ReactNode[] = [];
      if (total && total.remaining > 0) {
        parts.push(
          <React.Fragment key="t">
            졸업까지 <Masked hidden={hidden}>{total.remaining}</Masked>학점
          </React.Fragment>
        );
      } else if (shortAreas.length > 0) {
        parts.push(
          <React.Fragment key="a">
            <Masked hidden={hidden}>{shortAreas.map(c => c.label).join('·')}</Masked> 학점 부족
          </React.Fragment>
        );
      }
      if (missing > 0) {
        parts.push(
          <React.Fragment key="m">
            {parts.length > 0 ? ', ' : ''}필수 <Masked hidden={hidden}>{missing}</Masked>개 남음
          </React.Fragment>
        );
      }
      if (parts.length > 0) lines.push({ to: 'graduation', text: <>{parts}</> });
    }
    const summary: Record<string, React.ReactNode> = {
      grades: grades ? (
        <>
          누적 평점 <Masked hidden={hidden}>{grades.totalGpa.toFixed(2)}</Masked>
        </>
      ) : null,
      record: record?.status ? <Masked hidden={hidden}>{record.status}</Masked> : null,
      graduation: academicData?.graduation && computed ? (
        <>
          달성률 <Masked hidden={hidden}>{academicData.graduation.completionPercent}%</Masked>
        </>
      ) : null,
    };
    return { lines, summary };
  }, [academicData, grades, record, studentNo, hidden, ongoingTitles]);

  if (!hasAcademicData(academicData)) {
    return (
      <div className="space-y-3.5">
      <div className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-3xl text-center shadow-sm space-y-3.5">
        <div>
          <h3 className="text-sm font-black text-zinc-900 dark:text-white">학사 정보</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
            종합정보시스템에서 성적·졸업 진단을 불러옵니다. 처음에는 몇 초 걸려요.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="w-full py-3.5 bg-hs-700 text-white font-bold text-xs rounded-2xl disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          {isLoading ? '처음 불러오는 중이에요 (몇 초 걸려요)' : '학사 정보 불러오기'}
        </button>
      </div>
      {/* 학사 규정은 앱 안 고정 데이터라 불러오기 전에도 볼 수 있음 */}
      <button
        onClick={() => onOpen('rules')}
        className="w-full flex items-center gap-3 px-4 py-3.5 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-left"
      >
        <span className="flex-1 text-sm font-bold text-zinc-900 dark:text-white">학사 규정</span>
        <ChevronRight className="w-4 h-4 text-zinc-400" />
      </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {lines.length > 0 && (
        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-2xl space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-black text-amber-900 dark:text-amber-200 mb-1">
            <AlertTriangle className="w-4 h-4" />
            확인할 것
          </div>
          {lines.map((l, i) => (
            <button
              key={i}
              onClick={() => onOpen(l.to)}
              className={`w-full flex items-center justify-between gap-2 py-1.5 text-left text-xs font-bold ${
                l.danger ? 'text-red-700 dark:text-red-400' : 'text-amber-900 dark:text-amber-100'
              }`}
            >
              <span>{l.text}</span>
              <ChevronRight className="w-4 h-4 flex-shrink-0 opacity-60" />
            </button>
          ))}
        </div>
      )}

      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
        {ACADEMIC_SCREENS.map(s => (
          <button
            key={s.id}
            onClick={() => onOpen(s.id)}
            className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-zinc-50 dark:active:bg-zinc-800/60"
          >
            <span className="flex-1 text-sm font-bold text-zinc-900 dark:text-white">{s.label}</span>
            {summary[s.id] && <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{summary[s.id]}</span>}
            <ChevronRight className="w-4 h-4 text-zinc-400 flex-shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
};
