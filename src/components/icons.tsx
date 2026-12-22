import type { SVGProps } from "react";

/** Minimal line icons drawn in the jade/graphite system — no emoji. */
type P = { className?: string; size?: number } & Omit<SVGProps<SVGSVGElement>, "ref">;

function Svg({ className, size = 20, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconLock = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
    <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
    <circle cx="12" cy="14.6" r="1.1" />
  </Svg>
);

export const IconUnlocked = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8.4 12.3l2.4 2.4 4.8-5.1" />
  </Svg>
);

export const IconKey = (p: P) => (
  <Svg {...p}>
    <circle cx="7" cy="12" r="3.2" />
    <path d="M10.2 12H20" />
    <path d="M17 12v3" />
    <path d="M20 12v3" />
  </Svg>
);

export const IconBulb = (p: P) => (
  <Svg {...p}>
    <path d="M9.2 17.5h5.6" />
    <path d="M10 20.5h4" />
    <path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2v1.7h5.2v-1.7c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
  </Svg>
);

export const IconHelp = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.8.4-1.1 1-1.1 1.8" />
    <circle cx="12" cy="16.6" r="0.5" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconDivide = (p: P) => (
  <Svg {...p}>
    <path d="M5 12h14" />
    <circle cx="12" cy="7.5" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="12" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconGrid = (p: P) => (
  <Svg {...p}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.3" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.3" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.3" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.3" />
  </Svg>
);

export const IconFlame = (p: P) => (
  <Svg {...p}>
    <path d="M12 3c2.2 2.8 4.2 4.6 4.2 8.2a4.2 4.2 0 0 1-8.4 0c0-1 .3-1.9.9-2.7.4 1.1 1.1 1.7 2 2-1-2.4.3-5.2 1.3-7.5z" />
  </Svg>
);

export const IconGift = (p: P) => (
  <Svg {...p}>
    <rect x="4" y="9.5" width="16" height="10.5" rx="1.4" />
    <path d="M3.2 9.5h17.6" />
    <path d="M12 9.5V20" />
    <path d="M12 9.5C11 6.5 7.6 6.6 7.6 8.3c0 1 1 1.2 1.6 1.2H12" />
    <path d="M12 9.5C13 6.5 16.4 6.6 16.4 8.3c0 1-1 1.2-1.6 1.2H12" />
  </Svg>
);

export const IconClock = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Svg>
);

/** Wall id -> icon, for onboarding + dashboard. */
export const WALL_ICON = {
  password: IconKey,
  riddle: IconBulb,
  trivia: IconHelp,
  math: IconDivide,
  minigame: IconGrid,
} as const;
