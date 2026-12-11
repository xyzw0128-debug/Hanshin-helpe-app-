import React from 'react';
import { CheckCircle2, AlertCircle, ChevronRight } from 'lucide-react';
import { Toggle } from './Toggle';

/** 설정·알림 설정 화면이 같이 쓰는 줄·묶음 모양 */
export const sectionClass =
  'bg-surface-container border border-outline-variant rounded-2xl divide-y divide-outline-variant';
export const smallButtonClass =
  'px-3 py-2 text-xs font-bold rounded-xl bg-primary text-on-primary disabled:opacity-40 whitespace-nowrap';

export const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="text-label-s font-bold text-on-surface-muted px-1 pt-1">{children}</h3>
);

export const ToggleRow: React.FC<{
  title: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}> = ({ title, description, checked, onChange, disabled }) => (
  <div className={`flex items-center justify-between gap-3 px-4 py-3 ${disabled ? 'opacity-50' : ''}`}>
    <div className="min-w-0">
      <div className="text-sm font-semibold text-on-surface">{title}</div>
      {description && <div className="text-label-s text-on-surface-muted mt-0.5">{description}</div>}
    </div>
    <Toggle checked={checked} onChange={onChange} label={title} disabled={disabled} />
  </div>
);

/** 하위 화면으로 들어가는 줄: 제목·설명, 오른쪽에 현재 상태와 › */
export const NavRow: React.FC<{ title: string; description?: string; value?: string; onClick: () => void }> = ({
  title,
  description,
  value,
  onClick,
}) => (
  <button onClick={onClick} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left">
    <div className="min-w-0">
      <div className="text-sm font-semibold text-on-surface">{title}</div>
      {description && <div className="text-label-s text-on-surface-muted mt-0.5">{description}</div>}
    </div>
    <span className="flex items-center gap-1 flex-shrink-0">
      {value && <span className="text-xs font-bold text-on-surface-muted">{value}</span>}
      <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-600" />
    </span>
  </button>
);

/** 알림이 늦거나 안 오는 원인 한 줄: 괜찮으면 체크, 아니면 설정 열기 버튼 */
export const CheckRow: React.FC<{ title: string; ok: boolean; okText: string; badText: string; action: string; onFix: () => void }> = ({
  title,
  ok,
  okText,
  badText,
  action,
  onFix,
}) => (
  <div className="flex items-center justify-between gap-3 px-4 py-3">
    <div className="min-w-0 flex items-start gap-2">
      {ok ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
      ) : (
        <AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
      )}
      <div className="min-w-0">
        <div className="text-sm font-semibold text-on-surface">{title}</div>
        <div className="text-label-s text-on-surface-muted mt-0.5">{ok ? okText : badText}</div>
      </div>
    </div>
    {!ok && (
      <button onClick={onFix} className={smallButtonClass}>
        {action}
      </button>
    )}
  </div>
);
