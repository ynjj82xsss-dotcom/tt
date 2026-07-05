import React from "react";

interface TrueTypeLogoProps {
  className?: string;
}

export const TrueTypeLogo: React.FC<TrueTypeLogoProps> = ({ className = "w-6 h-6" }) => {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        {/* Glowing terracotta gradient */}
        <linearGradient id="logoGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F0A57C" />
          <stop offset="100%" stopColor="#E28D5E" />
        </linearGradient>
        {/* Premium metallic silver gradient */}
        <linearGradient id="silverGradient" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#A39E96" />
          <stop offset="50%" stopColor="#D5D2CD" />
          <stop offset="100%" stopColor="#8A857E" />
        </linearGradient>
        {/* Soft shadow filter */}
        <filter id="logoShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#E28D5E" floodOpacity="0.15" />
        </filter>
      </defs>

      {/* Outer Squircle Ring */}
      <rect
        x="6"
        y="6"
        width="88"
        height="88"
        rx="24"
        stroke="url(#silverGradient)"
        strokeWidth="3.5"
        className="stroke-stone-300 dark:stroke-stone-700"
        opacity="0.8"
      />
      
      {/* Accent Inner Soft Squircle */}
      <rect
        x="12"
        y="12"
        width="76"
        height="76"
        rx="18"
        fill="url(#logoGradient)"
        fillOpacity="0.04"
        stroke="url(#logoGradient)"
        strokeWidth="1.5"
        strokeDasharray="4 3"
        opacity="0.7"
      />

      {/* Stylized Geometric Left "T" */}
      <path
        d="M26 28 H60 V36 H47 V72 H39 V36 H26 V28 Z"
        fill="currentColor"
        className="text-stone-800 dark:text-stone-200"
        filter="url(#logoShadow)"
      />

      {/* Stylized Interlocking Terracotta Right "T" */}
      <path
        d="M40 38 H74 V46 H61 V72 H53 V46 H40 V38 Z"
        fill="url(#logoGradient)"
        filter="url(#logoShadow)"
      />

      {/* Glow Center Point - Symbolizing AI Alignment and Typography core */}
      <circle
        cx="50"
        cy="72"
        r="4.5"
        fill="url(#logoGradient)"
        className="animate-pulse"
      />
    </svg>
  );
};

