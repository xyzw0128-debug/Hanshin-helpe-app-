import React from 'react';
import { NoticeItem } from '../types';
import { Sparkles, Paperclip } from 'lucide-react';

interface NoticeCardProps {
  item: NoticeItem;
  isRead?: boolean;
  onClick: () => void;
}

const NoticeCardInner: React.FC<NoticeCardProps> = ({ item, isRead = true, onClick }) => {
  return (
    <div
      onClick={onClick}
      className={`bg-surface-container border border-outline-variant ${
        item.isUrgent ? 'border-l-4 border-l-urgent' : ''
      } p-4 rounded-card shadow-sm space-y-3 cursor-pointer active:scale-[0.99] transition-transform`}
    >
      <div className="flex items-center justify-between">
        <span
          className={`px-2 py-1 text-label-m font-bold rounded-chip ${
            item.isUrgent ? 'bg-urgent text-on-urgent' : 'bg-surface-container-high text-on-surface-variant'
          }`}
        >
          {item.isUrgent ? '🚨 긴급 공지' : '일반 공지'}
        </span>
        <span className="text-label-m text-on-surface-muted flex items-center gap-1.5">
          {!isRead && (
            <span className="px-1.5 py-0.5 bg-primary text-on-primary text-label-s rounded-full">
              N
            </span>
          )}
          {item.dateStr || '최근'} 등록 • 터치 시 전문
        </span>
      </div>

      <div>
        <span className="text-label-m text-on-surface-muted">{item.courseNm}</span>
        <h4 className={`text-body-m mt-1 ${isRead ? 'font-semibold text-on-surface-variant' : 'font-bold text-on-surface'}`}>
          {item.title}
        </h4>
        {item.attachments && item.attachments.length > 0 && (
          <p className="text-label-m text-on-surface-muted mt-1 flex items-center gap-1">
            <Paperclip className="w-3.5 h-3.5" />
            첨부파일 {item.attachments.length}개
          </p>
        )}
      </div>

      <div className="p-3 bg-surface-container-high rounded-control space-y-1.5">
        <div className="text-label-m text-on-surface-variant flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-primary" /> 핵심 요약
        </div>
        <ul className="text-body-s text-on-surface-variant space-y-1 pl-1">
          {item.summaryLines.map((line, idx) => (
            <li key={idx}>• {line}</li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export const NoticeCard = React.memo(NoticeCardInner);
