import React from 'react';
import { AssignmentItem } from '../types';
import { Flame } from 'lucide-react';
import { deadlineStatus } from '../utils/date';
import { urgencyOf, URGENCY_BADGE, URGENCY_CARD, URGENCY_TEXT } from '../utils/urgency';

interface AssignmentCardProps {
  item: AssignmentItem;
  /** 지금 시각(ms, 매 분 바뀜). D-day·남은 시간을 동기화 시점이 아니라 이 값으로 계산 */
  nowMs: number;
  /** 할 일 > 전체처럼 종류가 섞인 목록에서 보여 줄 종류 꼬리표 (과제·퀴즈·강의) */
  kindLabel?: string;
  onClick: () => void;
}

const AssignmentCardInner: React.FC<AssignmentCardProps> = ({ item, nowMs, onClick, kindLabel }) => {
  const deadlineMs = item.deadlineDate ? new Date(item.deadlineDate).getTime() : NaN;
  const { badgeText, timeLeftText } = deadlineStatus(deadlineMs, item.isSubmitted, new Date(nowMs));
  const u = urgencyOf(deadlineMs, item.isSubmitted, nowMs);
  const isDone = u === 'done';

  return (
    <div
      onClick={onClick}
      className={`bg-surface-container ${URGENCY_CARD[u]} ${isDone ? 'opacity-80' : ''} p-4 rounded-card shadow-sm space-y-2 cursor-pointer active:scale-[0.99] transition-transform`}
    >
      <div className="flex items-center justify-between">
        <span className={`px-2 py-1 text-label-m font-bold rounded-chip ${URGENCY_BADGE[u]} flex items-center gap-1`}>
          {u === 'urgent' && <Flame className="w-3.5 h-3.5" />}
          {badgeText}
        </span>
        <span
          className={`text-label-s px-2 py-1 rounded-chip ${
            item.isSubmitted ? 'text-done bg-done-container' : 'text-urgent bg-urgent-container'
          }`}
        >
          {item.isSubmitted ? '제출완료' : '미제출'}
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
        <h4 className={`text-body-m font-bold mt-1 ${isDone ? 'text-on-surface-muted' : 'text-on-surface'}`}>{item.title}</h4>
      </div>

      <div className="text-label-m text-on-surface-muted flex items-center justify-between pt-2 border-t border-outline-variant">
        <span>
          남은 시간: <b className={URGENCY_TEXT[u]}>{timeLeftText}</b>
        </span>
        <span>터치 시 상세 정보 ›</span>
      </div>
    </div>
  );
};

export const AssignmentCard = React.memo(AssignmentCardInner);
