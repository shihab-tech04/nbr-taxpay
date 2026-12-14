import type { CSSProperties, ReactElement } from 'react';

// Static monoline SVG illustrations rendered via native React JSX.
const svgProps = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 96 96',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const lineArtSvg = {
  wallet: (
    <svg {...svgProps}>
      <rect x="27" y="17" width="40" height="24" rx="3" transform="rotate(-10 47 29)" className="la-accent" />
      <circle cx="47" cy="29" r="5" transform="rotate(-10 47 29)" />
      <rect x="14" y="33" width="62" height="44" rx="8" className="la-paper" />
      <path d="M82 49 H63 a8 8 0 0 0 0 16 H82 Z" className="la-paper" />
      <circle cx="64" cy="57" r="2.5" />
      <circle cx="21" cy="77" r="9" className="la-accent" />
      <circle cx="21" cy="77" r="4.5" />
    </svg>
  ),
  paymentCard: (
    <svg {...svgProps}>
      <path d="M24 27 L64 18 a6 6 0 0 1 7.2 4.5 L75 38" className="la-accent" />
      <rect x="12" y="32" width="64" height="42" rx="7" className="la-paper" />
      <path d="M12 44 H76" />
      <path d="M22 57 H40 M22 64 H34" />
      <circle cx="72" cy="64" r="13" fill="#162d53" stroke="#162d53" />
      <path d="M66.5 64 L70.2 67.8 L77.5 60.2" stroke="#ffffff" strokeWidth={2.5} />
    </svg>
  ),
  receipts: (
    <svg {...svgProps}>
      <path d="M22 14 h36 v58 l-6 -4 -6 4 -6 -4 -6 4 -6 -4 -6 4 z" className="la-paper" />
      <path d="M30 28 h20 M30 36 h20 M30 44 h12" />
      <circle cx="64" cy="64" r="15" className="la-accent" />
      <path d="M64 56 v8 l6 4" />
    </svg>
  ),
  certificate: (
    <svg {...svgProps}>
      <rect x="10" y="18" width="76" height="54" rx="4" className="la-paper" />
      <rect x="17" y="25" width="62" height="40" rx="2" strokeOpacity={0.35} />
      <path d="M27 37 h42 M27 45 h28" />
      <path d="M59 66 L55 82 L60.5 79 L64 83 L64 70 Z" className="la-accent" />
      <path d="M69 66 L73 82 L67.5 79 L64 83 L64 70 Z" className="la-accent" />
      <circle cx="64" cy="61" r="10" className="la-accent" />
      <circle cx="64" cy="61" r="4.5" />
    </svg>
  ),
  edit: (
    <svg {...svgProps}>
      <path d="M20 12 h34 l14 14 v58 h-48 z" className="la-paper" />
      <path d="M54 12 v14 h14" />
      <path d="M28 38 h28 M28 46 h28 M28 54 h18" />
      <path d="M28 70 c3 -6 7 -6 9 0 s6 3 10 -3" />
      <g transform="rotate(35 70 56)">
        <rect x="65" y="26" width="10" height="38" rx="2" className="la-accent" />
        <path d="M65 64 l5 9 5 -9" />
        <path d="M65 33 h10" />
      </g>
    </svg>
  ),
  repeat: (
    <svg {...svgProps}>
      <path d="M21 48 A27 27 0 0 1 65.4 27.3" />
      <path d="M63.1 18.6 L65.4 27.3 L56.4 26.5" />
      <path d="M75 48 A27 27 0 0 1 30.6 68.7" />
      <path d="M32.9 77.4 L30.6 68.7 L39.6 69.5" />
      <circle cx="48" cy="48" r="12" className="la-accent" />
      <circle cx="48" cy="48" r="6" />
    </svg>
  ),
  folder: (
    <svg {...svgProps}>
      <path d="M12 28 a4 4 0 0 1 4 -4 h20 l6 6 h38 a4 4 0 0 1 4 4 v40 a4 4 0 0 1 -4 4 h-64 a4 4 0 0 1 -4 -4 z" className="la-paper" />
      <rect x="22" y="18" width="46" height="34" rx="2" className="la-paper" />
      <path d="M30 28 h22 M30 36 h16" />
      <path d="M58 18 V34 L62 31 L66 34 V18 Z" className="la-accent" />
      <path d="M12 46 a4 4 0 0 1 4 -4 h64 a4 4 0 0 1 4 4 v28 a4 4 0 0 1 -4 4 h-64 a4 4 0 0 1 -4 -4 z" className="la-accent" />
    </svg>
  ),
  shield: (
    <svg {...svgProps}>
      <path d="M48 12 L76 22 V44 C76 62 64 75 48 84 C32 75 20 62 20 44 V22 Z" className="la-paper" />
      <path d="M48 22 L67 29 V44 C67 57 59 66 48 73 C37 66 29 57 29 44 V29 Z" className="la-accent" stroke="none" />
      <path d="M37 47 L45 55 L60 39" strokeWidth={3} />
    </svg>
  ),
  guide: (
    <svg {...svgProps}>
      <path d="M48 42 C40 36 28 34 14 36 V74 C28 72 40 74 48 80 Z" className="la-paper" />
      <path d="M48 42 C56 36 68 34 82 36 V74 C68 72 56 74 48 80 Z" className="la-paper" />
      <path d="M22 47 C28 46 34 47 40 50 M22 56 C28 55 34 56 40 59 M56 50 C62 47 68 46 74 47 M56 59 C62 56 68 55 74 56" />
      <circle cx="48" cy="19" r="8" className="la-accent" />
      <path d="M45 29.5 h6 M46 33 h4" />
      <path d="M48 4 v3 M35 9 l2.5 2.5 M61 9 l-2.5 2.5 M31 20 h3 M62 20 h3" />
    </svg>
  ),
  search: (
    <svg {...svgProps}>
      <path d="M16 12 h32 l12 12 v52 h-44 z" className="la-paper" />
      <path d="M48 12 v12 h12" />
      <path d="M24 34 h22 M24 42 h18 M24 50 h12" />
      <path d="M69 69 L82 82" strokeWidth={5} />
      <circle cx="58" cy="58" r="15" className="la-accent" />
      <path d="M50.5 54.5 a8 8 0 0 1 6.5 -5" strokeOpacity={0.55} />
    </svg>
  ),
} satisfies Record<string, ReactElement>;

export type LineArtName = keyof typeof lineArtSvg;

export function LineArt({
  name,
  accent,
  className = '',
}: {
  name: LineArtName;
  accent: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={'home2-line-art block ' + className}
      style={{ '--la-accent': accent } as CSSProperties}
    >
      {lineArtSvg[name]}
    </span>
  );
}
