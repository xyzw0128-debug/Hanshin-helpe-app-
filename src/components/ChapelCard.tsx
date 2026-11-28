import React from 'react';
import { Armchair } from 'lucide-react';
import { ChapelInfo } from '../types';

/** 수업 > 시간표 아래 채플 좌석 (이번 학기 채플을 들을 때만, docs/ia-redesign.md 3.4) */
export const ChapelCard: React.FC<{ chapel: ChapelInfo }> = ({ chapel }) => {
  const seat = (chapel.seats || []).find(s => s.floor || s.seatName || s.seatCode);
  return (
    <div className="mt-3.5 p-4 bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-sm flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-hs-50 dark:bg-hs-950/60 text-hs-700 dark:text-hs-300 flex items-center justify-center flex-shrink-0">
        <Armchair className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xs font-black text-zinc-900 dark:text-white">채플 좌석</div>
        {seat ? (
          <div className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5">
            {[seat.floor, seat.seatName || seat.seatCode].filter(Boolean).join(' · ')}
            {(seat.dayOfWeek || seat.timeLabel) && (
              <span className="text-zinc-500"> ({[seat.dayOfWeek, seat.timeLabel].filter(Boolean).join(' ')})</span>
            )}
          </div>
        ) : (
          <div className="text-xs text-zinc-500 mt-0.5">좌석이 아직 배정되지 않았어요.</div>
        )}
      </div>
    </div>
  );
};
