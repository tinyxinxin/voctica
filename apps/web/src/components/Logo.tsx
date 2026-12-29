import React from "react";

/**
 * Voctica logo mark — a voice made visible.
 *
 * A solid deep-teal rounded tile holds a white "V" that doubles as the jaw line
 * of a talking avatar, with three short waveform bars beneath it (vox = voice).
 * Flat, single-colour tile — no gradients, no glow.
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
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#0a8f78" />
      {/* V — jaw line of the talking avatar */}
      <path
        d="M13.2 15.4c-.3-1.1.3-2.2 1.4-2.5 1-.3 2.1.1 2.6 1.1L24 27.6l6.8-13.6c.5-1 1.6-1.4 2.6-1.1 1.1.3 1.7 1.4 1.4 2.5l-.2.6-9.5 17.2c-.5.9-1.3 1.4-2.3 1.4s-1.8-.5-2.3-1.4l-9.5-17.2-.1-.6Z"
        fill="#ffffff"
      />
      {/* waveform bars — the voice */}
      <rect x="17.6" y="37.4" width="2.8" height="3.4" rx="1.4" fill="#8fe8d6" />
      <rect x="22.6" y="36.4" width="2.8" height="4.4" rx="1.4" fill="#8fe8d6" />
      <rect x="27.6" y="37.4" width="2.8" height="3.4" rx="1.4" fill="#8fe8d6" />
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
