import React from 'react';

/** Subtle flowing pitch wave silhouette shared across Hero & Onboarding surfaces */
export const WaveDecor: React.FC<{ variant?: 'auth' | 'hero' }> = ({ variant = 'auth' }) => {
  const topPrimary =
    variant === 'hero' ? 'rgba(194, 245, 66, 0.14)' : 'rgba(26, 154, 92, 0.32)';
  const topHighlight =
    variant === 'hero' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(194, 245, 66, 0.14)';
  const bottomCurve =
    variant === 'hero' ? 'rgba(6, 36, 22, 0.28)' : 'rgba(26, 154, 92, 0.26)';

  return (
    <>
      <svg
        className="wave-svg-top"
        viewBox="0 0 400 140"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0,0 L400,0 L400,115 C315,130 275,35 160,35 C85,35 45,62 0,48 Z"
          fill={topPrimary}
        />
        <path
          d="M0,0 L400,0 L400,72 C330,88 280,14 175,18 C95,21 50,38 0,24 Z"
          fill={topHighlight}
        />
      </svg>
      <svg
        className="wave-svg-bottom"
        viewBox="0 0 400 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0,32 C85,12 155,72 260,65 C330,60 368,38 400,45 L400,100 L0,100 Z"
          fill={bottomCurve}
        />
      </svg>
    </>
  );
};
