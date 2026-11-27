import React from 'react';

interface ApertureLogoProps {
  className?: string;
  showText?: boolean;
  variant?: 'auto' | 'dark';
}

export const ApertureLogo: React.FC<ApertureLogoProps> = ({
  className = 'w-8 h-8',
  showText = true,
  variant = 'auto',
}) => {
  const isSidebarDark = variant === 'dark';

  return (
    <div className="flex items-center gap-2.5 select-none overflow-hidden max-w-full">
      {/* Refined Aperture 'A' Logo Mark */}
      <svg viewBox="0 0 100 100" className={`${className} shrink-0 drop-shadow-sm`} fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="apertureBlue" x1="20" y1="10" x2="80" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isSidebarDark ? '#38bdf8' : '#1e40af'} />
            <stop offset="100%" stopColor={isSidebarDark ? '#0284c7' : '#1d4ed8'} />
          </linearGradient>
          <linearGradient id="apertureLightBlue" x1="55" y1="55" x2="80" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#bae6fd" />
            <stop offset="100%" stopColor="#60a5fa" />
          </linearGradient>
        </defs>

        <path d="M50 10 L18 90 L38 90 L50 56 L55 68 L63 68 L50 10 Z" fill="url(#apertureBlue)" />
        <path d="M50 10 L82 90 L68 90 L53 58 L50 10 Z" fill={isSidebarDark ? '#0ea5e9' : '#2563eb'} />
        <path d="M50 58 L58 56 L68 56 L55 68 Z" fill="#38bdf8" />
        <path d="M55 68 L68 56 L82 90 L64 90 Z" fill="url(#apertureLightBlue)" />
      </svg>

      {showText && (
        <div className="flex flex-col truncate min-w-0">
          <span
            className={`text-xs font-extrabold tracking-tight uppercase font-sans truncate ${
              isSidebarDark ? 'text-white' : 'text-slate-900 dark:text-white'
            }`}
          >
            D2 Aerospace
          </span>
          <span
            className={`text-[10px] font-semibold font-sans tracking-tight truncate ${
              isSidebarDark ? 'text-cyan-300' : 'text-cyan-600 dark:text-cyan-400'
            }`}
          >
            Handling &amp; Inspection
          </span>
        </div>
      )}
    </div>
  );
};
