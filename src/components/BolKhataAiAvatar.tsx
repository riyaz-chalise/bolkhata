import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import aiAvatarImg from '../assets/images/bolkhata_ai_avatar_1797151697405.jpg';

interface BolKhataAiAvatarProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  active?: boolean;
  thinking?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-6 h-6 rounded-lg',
  sm: 'w-8 h-8 rounded-xl',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl',
};

export const BolKhataAiAvatar: React.FC<BolKhataAiAvatarProps> = ({
  size = 'sm',
  active = false,
  thinking = false,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {(active || thinking) && !prefersReducedMotion && (
        <motion.span
          aria-hidden="true"
          className={`absolute -inset-1 border border-[#10B981] ${
            size === 'lg' ? 'rounded-2xl' : 'rounded-xl'
          }`}
          animate={
            thinking
              ? { opacity: [0.35, 0.9, 0.35], scale: [0.98, 1.05, 0.98] }
              : { opacity: [0.45, 0.95, 0.45], scale: [1, 1.08, 1] }
          }
          transition={{ repeat: Infinity, duration: thinking ? 1.2 : 1.5, ease: 'easeInOut' }}
        />
      )}

      {!imgFailed ? (
        <img
          src={aiAvatarImg}
          alt="BolaKhata AI Avatar"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover border border-[#10B981]/35 bg-[#14243A] ${SIZE_CLASSES[size]}`}
        />
      ) : (
        <svg
          viewBox="0 0 48 48"
          className={`w-full h-full bg-[#14243A] ${SIZE_CLASSES[size]}`}
          aria-label="BolaKhata AI Avatar"
        >
          <rect width="48" height="48" rx="12" fill="#14243A" />
          <circle cx="24" cy="24" r="16" stroke="#10B981" strokeWidth="1.8" fill="none" />
          <circle cx="24" cy="24" r="11" stroke="#10B981" strokeOpacity="0.45" strokeWidth="1.4" fill="none" />
          <polygon points="24,13 32,27 24,33 16,27" fill="#FFFFFF" />
          <polygon points="24,13 32,27 24,33" fill="#10B981" />
        </svg>
      )}
    </div>
  );
};
