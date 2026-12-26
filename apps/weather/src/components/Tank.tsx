/** A reservoir as a drop of glass, with as much water in it as it has. */
export function Tank(props: { full: number; className?: string }) {
  const level = 38 - props.full * 36;
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={props.className}>
      <defs>
        <clipPath id="tank">
          <circle cx="20" cy="20" r="17.5" />
        </clipPath>
        <linearGradient id="tank-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cd4ff" />
          <stop offset="1" stopColor="#1668c9" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="18.5" fill="#0a1a30" fillOpacity="0.72" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.6" />
      <g clipPath="url(#tank)">
        <path d={`M0 ${level} q5 -3 10 0 t10 0 t10 0 t10 0 V40 H0 Z`} fill="url(#tank-water)" />
      </g>
      <path d="M8.5 14 A13 13 0 0 1 16 7.6" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
