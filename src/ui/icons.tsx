// Line icons in the current text colour, so they fit the black and white theme.

export function CubeIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden>
      <path strokeWidth={1.6} d="M12 2.5 20.5 7.25v9.5L12 21.5 3.5 16.75v-9.5ZM3.5 7.25 12 12l8.5-4.75M12 12v9.5" />
      <path
        strokeWidth={0.7}
        d="M6.33 8.83 14.83 4.08M9.17 10.42l8.5-4.75M6.33 5.67l8.5 4.75M9.17 4.08l8.5 4.75M6.33 8.83v9.5M9.17 10.42v9.5M3.5 10.42l8.5 4.75M3.5 13.58l8.5 4.75M14.83 10.42v9.5M17.67 8.83v9.5M12 15.17l8.5-4.75M12 18.33l8.5-4.75"
      />
    </svg>
  );
}

export function MoreIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" strokeDasharray="3 3" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

export function MicIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </svg>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function SunIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...line} aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </svg>
  );
}

export function MoonIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...line} aria-hidden>
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
    </svg>
  );
}

export function MonitorIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...line} aria-hidden>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}
