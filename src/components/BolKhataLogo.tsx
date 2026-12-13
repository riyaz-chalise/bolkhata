import React from 'react';

export const BolKhataLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="8" fill="#14243A" />
        <path
          d="M9 21V11C9 9.89543 9.89543 9 11 9H17.5C19.433 9 21 10.567 21 12.5C21 13.784 20.308 14.906 19.276 15.515C20.605 16.055 21.5 17.358 21.5 18.875C21.5 20.877 19.877 22.5 17.875 22.5H10.5C9.67157 22.5 9 21.8284 9 21Z"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M24 12.5V19.5" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M27 14.5V17.5" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-bold tracking-tight text-[#14243A] whitespace-nowrap">
          BolKhata
        </span>
      )}
    </div>
  );
};
