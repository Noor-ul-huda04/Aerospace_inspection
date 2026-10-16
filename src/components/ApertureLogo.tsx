import React from 'react';

export const ApertureLogo: React.FC<{ className?: string; showText?: boolean }> = ({ className = "w-7 h-7", showText = true }) => {
  return (
    <div className="flex items-center gap-2 select-none overflow-hidden max-w-full">
      {/* Refined Aperture 'A' Logo Mark */}
      <svg viewBox="0 0 100 100" className={`${className} shrink-0 drop-shadow-sm`} fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="apertureBlue" x1="20" y1="10" x2="80" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1e40af" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
          <linearGradient id="apertureLightBlue" x1="55" y1="55" x2="80" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#93c5fd" />
            <stop offset="100%" stopColor="#60a5fa" />
          </linearGradient>
        </defs>

        {/* Left & Apex Structure of 'A' (Dark Royal Blue) */}
        <path d="M50 10 L18 90 L38 90 L50 56 L55 68 L63 68 L50 10 Z" fill="url(#apertureBlue)" />
        
        {/* Upper Right Leg of 'A' */}
        <path d="M50 10 L82 90 L68 90 L53 58 L50 10 Z" fill="#2563eb" />

        {/* Aperture Shutter / Horizontal Cutout Feature on Right Leg */}
        <path d="M50 58 L58 56 L68 56 L55 68 Z" fill="#3b82f6" />

        {/* Lower Right Leg Shading (Light Ice Blue matching uploaded sign) */}
        <path d="M55 68 L68 56 L82 90 L64 90 Z" fill="url(#apertureLightBlue)" />
      </svg>

      {showText && (
        <div className="flex flex-col truncate min-w-0">
          <span className="text-[11px] font-extrabold tracking-tight text-slate-900 dark:text-white uppercase font-sans truncate">
            Aperture Venture Studio
          </span>
          <span className="text-[9px] font-bold text-cyan-600 dark:text-cyan-400 font-sans tracking-tight truncate">
            Aerospace Inspection
          </span>
        </div>
      )}
    </div>
  );
};
