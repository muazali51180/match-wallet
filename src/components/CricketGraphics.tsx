import React from 'react';

export const PitchBrandIcon: React.FC<{ size?: number }> = ({ size = 36 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <defs>
      <linearGradient id="pt-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#1A9A5C" />
        <stop offset="1" stopColor="#0A5A37" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="18" fill="url(#pt-bg)" />
    <circle cx="31" cy="31" r="17" fill="#E63946" />
    <path
      d="M21 18C25 25 25 37 21 44"
      stroke="#FFE5E8"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeDasharray="3.2 3.2"
    />
    <path
      d="M41 18C37 25 37 37 41 44"
      stroke="#FFE5E8"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeDasharray="3.2 3.2"
    />
    <circle cx="46" cy="46" r="11" fill="#C2F542" stroke="#0A5A37" strokeWidth="2.5" />
    <path
      d="M41.5 46L44.8 49.3L51 43"
      stroke="#10210A"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const PitchCardGraphic: React.FC = () => (
  <svg
    width="108"
    height="76"
    viewBox="0 0 108 76"
    fill="none"
    aria-hidden="true"
    style={{ flexShrink: 0, opacity: 0.92 }}
  >
    <rect x="4" y="8" width="100" height="60" rx="14" fill="rgba(194, 245, 66, 0.14)" stroke="rgba(194, 245, 66, 0.35)" strokeWidth="1.5" />
    <circle cx="62" cy="38" r="6" fill="#E63946" />
  </svg>
);
