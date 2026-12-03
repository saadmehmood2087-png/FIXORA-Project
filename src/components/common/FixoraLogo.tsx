import React from 'react';

interface FixoraLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

/**
 * FIXORA Brand Mark
 * Combines a modern architectural house roofline with a subtle integrated
 * precision wrench silhouette in negative space.
 */
export const FixoraLogo: React.FC<FixoraLogoProps> = ({
  variant = 'dark',
  size = 'md',
}) => {
  const iconSizes = {
    sm: 'w-8 h-8',
    md: 'w-9 h-9',
    lg: 'w-11 h-11',
  };

  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  const textColor = variant === 'light' ? 'text-white' : 'text-[#0A1628]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconSizes[size]} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="fixoraBrandGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0D9488" />
            <stop offset="1" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        {/* Rounded architectural base tile */}
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="10"
          fill={variant === 'light' ? '#11223D' : '#0A1628'}
          stroke={variant === 'light' ? 'rgba(255,255,255,0.14)' : 'rgba(10,22,40,0.08)'}
          strokeWidth="1"
        />
        {/* Crisp house roofline & walls */}
        <path
          d="M9.5 19.2L20 10.2L30.5 19.2"
          stroke="url(#fixoraBrandGrad)"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 17.5V28.5C12.5 29.3284 13.1716 30 14 30H26C26.8284 30 27.5 29.3284 27.5 28.5V17.5"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Subtle integrated wrench / repair spanner core inside the home */}
        <path
          d="M20 26.8V20.8M20 20.8C21.65 20.8 22.9 19.55 22.9 17.95C22.9 17.4 22.74 16.88 22.46 16.45L20.85 18.06L19.15 18.06L17.54 16.45C17.26 16.88 17.1 17.4 17.1 17.95C17.1 19.55 18.35 20.8 20 20.8Z"
          stroke="#22D3EE"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-extrabold tracking-tight ${textSizes[size]} ${textColor}`}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        FIXORA
      </span>
    </span>
  );
};
