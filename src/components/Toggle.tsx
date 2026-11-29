import React from 'react';

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string; // 접근성용 이름
  disabled?: boolean;
}

export const Toggle: React.FC<ToggleProps> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative w-10 h-6 flex-shrink-0 rounded-full transition-colors disabled:opacity-40 ${
      checked ? 'bg-primary' : 'bg-outline'
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full shadow transition-transform ${checked ? 'bg-on-primary' : 'bg-white'} ${
        checked ? 'translate-x-4' : ''
      }`}
    />
  </button>
);
