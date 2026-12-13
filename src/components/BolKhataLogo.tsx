import React, { useState } from 'react';
import brandLogoImg from '../assets/images/bolkhata_brand_logo_1797151824532.jpg';

export const BolKhataLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      {!imgFailed ? (
        <img
          src={brandLogoImg}
          alt="BolaKhata Logo"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#E2E8F0]"
        />
      ) : (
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
            d="M8.5 9.5L16 7.5V23.5H10C9.17 23.5 8.5 22.83 8.5 22V9.5Z"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M10.5 11.5H15C16.9 11.5 18 12.6 18 14.2C18 15.2 17.4 16 16.5 16.4C17.6 16.8 18.3 17.7 18.3 18.9C18.3 20.6 17 21.8 15 21.8H10.5V11.5Z"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="20.8" y="10" width="2.4" height="13.5" rx="0.8" fill="#10B981" />
          <rect x="24.6" y="13.5" width="2.4" height="10" rx="0.8" fill="#10B981" />
        </svg>
      )}
      {!compact && (
        <span className="font-display text-lg font-bold tracking-tight text-[#14243A] whitespace-nowrap">
          BolaKhata
        </span>
      )}
    </div>
  );
};
