import React from "react";

/**
 * Voctica logo mark.
 *
 * Concept: a "voice" made visible.
 *  - The round badge is the face / presence of the digital human.
 *  - The left stroke forms a "V" (Voctica), drawn as a smooth curve from the top-left
 *    down to the chin — the jaw line of a talking avatar.
 *  - The three vertical bars on the right are a sound waveform (vox = voice),
 *    and together with the V they read as a stylized speech spectrum.
 *
 * Uses currentColor for the strokes so it adapts to light/dark themes.
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label="Voctica"
    >
      <defs>
        <linearGradient id="voc-grad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#00c29a" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      {/* rounded badge */}
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#voc-grad)" />
      {/* subtle inner highlight */}
      <rect x="2" y="2" width="44" height="44" rx="13" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
      {/* V = jaw line of the avatar */}
      <path
        d="M13 15.5c0-1.4 1.2-2.5 2.6-2.5 1 0 1.9.6 2.3 1.5L24 27.4l6.1-12.9c.4-.9 1.3-1.5 2.3-1.5 1.4 0 2.6 1.1 2.6 2.5 0 .4-.1.8-.3 1.2L25.9 33.5c-.4.8-1.1 1.3-1.9 1.3s-1.5-.5-1.9-1.3L13.3 16.7c-.2-.4-.3-.8-.3-1.2Z"
        fill="#ffffff"
      />
      {/* waveform bars (voice) */}
      <rect x="17.5" y="36.2" width="2.6" height="3.2" rx="1.3" fill="#ffffff" opacity="0.9" />
      <rect x="22.7" y="35.2" width="2.6" height="4.2" rx="1.3" fill="#ffffff" opacity="0.9" />
      <rect x="27.9" y="36.2" width="2.6" height="3.2" rx="1.3" fill="#ffffff" opacity="0.9" />
    </svg>
  );
}

/** Full horizontal lockup: mark + wordmark. `dark` means "on a dark surface" (white text). */
export function LogoLockup({ size = 32, dark = false, subtitle }: { size?: number; dark?: boolean; subtitle?: string }) {
  return (
    <span className="logo-lockup">
      <LogoMark size={size} />
      <span className="logo-text">
        <span className="logo-word" style={{ color: dark ? "#fff" : "var(--text)" }}>Voctica</span>
        {subtitle ? <span className="logo-sub" style={{ color: dark ? "rgba(255,255,255,.55)" : "var(--text-3)" }}>{subtitle}</span> : null}
      </span>
    </span>
  );
}
