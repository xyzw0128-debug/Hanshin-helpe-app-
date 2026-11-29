import React from 'react';
import { LectureItem } from '../types';
import { Check, Flame, CalendarPlus } from 'lucide-react';
import { parseLectureDeadline, stripLectureProgress } from '../services/lmsScraper';
import { deadlineStatus, formatDeadlineDateTime } from '../utils/date';
import { addDeadlineToCalendar } from '../services/appShell';
import { urgencyOf, URGENCY_BADGE, URGENCY_CARD, URGENCY_TEXT } from '../utils/urgency';

interface LectureCardProps {
  item: LectureItem;
  /** 지금 시각(ms, 매 분 바뀜). 이 값이 바뀌어야 다시 그려져 남은 시간이 멈춰 있지 않음 (React.memo) */
  nowMs: number;
  /** 할 일 > 전체처럼 종류가 섞인 목록에서 보여 줄 종류 꼬리표 (과제·퀴즈·강의) */
  kindLabel?: string;
}

const LectureCardInner: React.FC<LectureCardProps> = ({ item, nowMs, kindLabel }) => {
  const done = item.isAttended;
  const deadlineMs = parseLectureDeadline(item.periodStr);
  const hasDeadline = Number.isFinite(deadlineMs);
  // 과제와 같은 D-day 규칙. 동기화 시점이 아니라 지금 시각 기준으로 계산
  const dday = !done && hasDeadline ? deadlineStatus(deadlineMs, false, new Date(nowMs)) : null;
  const u = done ? 'done' : urgencyOf(deadlineMs, false, nowMs);
  const expired = u === 'overdue';
  const isUrgent = u === 'urgent';
  const muted = done || expired;

  const badgeText = done ? '완료' : dday ? dday.badgeText : '기한 없음';

  const status = done
    ? { text: '출석 인정', className: 'text-done bg-done-container' }
    : item.progressPercent > 0
    ? { text: '진행 중', className: 'text-soon bg-soon-container' }
    : { text: '미수강', className: 'text-urgent bg-urgent-container' };

  const barClass = done ? 'bg-done' : isUrgent ? 'bg-urgent' : 'bg-primary';
  const percentClass = done ? 'text-done' : isUrgent ? 'text-urgent' : 'text-on-surface-variant';

  return (
    <div className={`bg-surface-container ${URGENCY_CARD[u]} ${muted ? 'opacity-80' : ''} p-4 rounded-card shadow-sm space-y-2.5`}>
      <div className="flex items-center justify-between">
        <span className={`px-2 py-1 text-label-m font-bold rounded-chip ${URGENCY_BADGE[u]} flex items-center gap-1`}>
          {isUrgent && <Flame className="w-3.5 h-3.5" />}
          {badgeText}
        </span>
        <span className={`text-label-s px-2 py-1 rounded-chip flex items-center gap-1 ${status.className}`}>
          {done && <Check className="w-3.5 h-3.5" />}
          {status.text}
        </span>
      </div>

      <div>
        <span className="text-label-m text-on-surface-muted">
          {kindLabel && (
            <span className="mr-1.5 px-1.5 py-px rounded-chip bg-surface-container-high text-label-s text-on-surface-variant">
              {kindLabel}
            </span>
          )}
          {item.courseNm}
        </span>
        <h4 className={`text-body-m font-bold mt-1 ${muted ? 'text-on-surface-muted' : 'text-on-surface'}`}>
          {stripLectureProgress(item.title)}
        </h4>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-label-m text-on-surface-muted">
          <span>학습 진도</span>
          <span className={`font-bold ${percentClass}`}>{item.progressPercent}%</span>
        </div>
        <div className="w-full h-2 bg-surface-container-high rounded-full overflow-hidden">
          <div className={`h-full ${barClass} rounded-full`} style={{ width: `${item.progressPercent}%` }} />
        </div>
      </div>

      <div className="text-label-m text-on-surface-muted flex items-center justify-between gap-2 pt-2 border-t border-outline-variant">
        <span className="truncate">
          {hasDeadline ? `${formatDeadlineDateTime(deadlineMs)} 종료` : item.periodStr || '종료시한 정보 없음'}
        </span>
        {dday && !expired && (
          <span className="flex items-center gap-1.5 flex-shrink-0">
            <b className={URGENCY_TEXT[u]}>{dday.timeLeftText}</b>
            <button
              onClick={() =>
                addDeadlineToCalendar({
                  title: stripLectureProgress(item.title),
                  courseNm: item.courseNm,
                  deadlineMs,
                  deadlineStr: item.periodStr,
                }).catch(e => alert(e?.message || '캘린더를 열 수 없습니다.'))
              }
              className="p-2.5 -m-2.5 text-on-surface-muted hover:text-primary"
              aria-label="캘린더에 추가"
            >
              <CalendarPlus className="w-4 h-4" />
            </button>
          </span>
        )}
      </div>
    </div>
  );
};

export const LectureCard = React.memo(LectureCardInner);
