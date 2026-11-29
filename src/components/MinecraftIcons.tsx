import React from 'react';

interface IconProps {
  material: string;
  color?: string;
  className?: string;
}

export const MinecraftItemIcon: React.FC<IconProps> = ({ material, color, className = 'w-6 h-6' }) => {
  const rgbColor = color ? `rgb(${color})` : undefined;

  switch (material) {
    case 'BARRIER':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="#EF4444" strokeWidth="2.75" />
          <path d="M6.2 6.2L17.8 17.8" stroke="#EF4444" strokeWidth="2.75" strokeLinecap="round" />
        </svg>
      );
    case 'BLAZE_ROD':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M5 19L19 5" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          <path d="M7 17L17 7" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="18.5" cy="5.5" r="2" fill="#FB923C" />
        </svg>
      );
    case 'STICK':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M5 19L19 5" stroke="#A16207" strokeWidth="3" strokeLinecap="round" />
          <path d="M8 16L16 8" stroke="#CA8A04" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'ENDER_PEARL':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" fill="#0F766E" stroke="#2DD4BF" strokeWidth="1.75" />
          <circle cx="10" cy="10" r="2.5" fill="#5EEAD4" opacity="0.85" />
          <circle cx="13.5" cy="13.5" r="1.5" fill="#042F2E" />
        </svg>
      );
    case 'FIREWORK_ROCKET':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M12 3L16 8H8L12 3Z" fill="#EF4444" />
          <rect x="9" y="8" width="6" height="9" rx="0.5" fill="#E2E8F0" />
          <path d="M9 11L15 13M9 14L15 16" stroke="#EF4444" strokeWidth="1.5" />
          <path d="M12 17V21" stroke="#A16207" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'FILLED_MAP':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="1.5" fill="#D6C7A1" stroke="#8C7A5B" strokeWidth="1.5" />
          <path d="M7 9H12V14H7V9Z" fill="#4ADE80" opacity="0.85" />
          <path d="M12 7H17V12H12V7Z" fill="#60A5FA" opacity="0.85" />
          <path d="M10 14L15 17" stroke="#DC2626" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'GREEN_WOOL':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="2" fill="#16A34A" stroke="#4ADE80" strokeWidth="1.5" />
          <path d="M7 9H11M13 15H17M8 15H10" stroke="#86EFAC" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'RED_WOOL':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="2" fill="#DC2626" stroke="#F87171" strokeWidth="1.5" />
          <path d="M7 9H11M13 15H17M8 15H10" stroke="#FCA5A5" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'COMPASS':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.75" />
          <path d="M12 6.5L14.2 12L12 17.5L9.8 12L12 6.5Z" fill="#EF4444" />
          <path d="M12 12L14.2 12L12 17.5L9.8 12L12 12Z" fill="#E2E8F0" />
        </svg>
      );
    case 'RED_BED':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="4" y="10" width="16" height="6" rx="1" fill="#DC2626" />
          <rect x="4" y="9" width="5" height="4" rx="1" fill="#F8FAFC" />
          <path d="M4 16V19M20 16V19" stroke="#A16207" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'LEATHER_HELMET':
    case 'LEATHER_CHESTPLATE':
    case 'LEATHER_LEGGINGS':
    case 'LEATHER_BOOTS':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M7 6L10 5H14L17 6L19 10L16 11V19H8V11L5 10L7 6Z"
            fill={rgbColor || '#B45309'}
            stroke="#E2E8F0"
            strokeOpacity="0.45"
            strokeWidth="1.25"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="5" y="5" width="14" height="14" rx="2" fill="#64748B" stroke="#94A3B8" strokeWidth="1.5" />
        </svg>
      );
  }
};
