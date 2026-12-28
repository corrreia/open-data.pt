import type { ReactNode } from "react";
import note from "../assets/note-100.webp";
import { SHELL } from "../text/shell";

type SiteKey = keyof typeof SHELL.sites;

interface BuiltSite {
  key: SiteKey;
  /** A site that is not on the air yet has no button: it would lead nowhere. */
  live: boolean;
  /** The site's own ground, ink, typeface and corners. Its typeface is loaded in index.html, for the letters of its name only. */
  look: string;
  picture: ReactNode;
}

/** A picture stands on the button's lower edge, as tall as the button, which cuts off what runs past it. */
function Picture({ width, children }: { width: number; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${width} 40`} width={width} height={40} aria-hidden="true" className="shrink-0 overflow-visible">
      {children}
    </svg>
  );
}

function Person({ x, skin, hair, top }: { x: number; skin: string; hair: string; top: string }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M-8.5 41V31.5Q-8.5 25 0 25T8.5 31.5V41Z" fill={top} />
      <rect x="-2.5" y="21" width="5" height="6.5" rx="2.5" fill={skin} />
      <rect x="-6" y="9.5" width="12" height="14.5" rx="6" fill={skin} />
      <path d="M-6.8 17Q-8 7 0 7T6.8 17L5.4 13.2Q0 13.6-2.6 11.4L-5.4 14Z" fill={hair} />
      <circle cx="-2.5" cy="16.8" r="0.9" fill="#1c1a2b" />
      <circle cx="2.5" cy="16.8" r="0.9" fill="#1c1a2b" />
      <path d="M-1.8 20.2Q0 21.6 1.8 20.2" fill="none" stroke="#1c1a2b" strokeWidth="0.9" strokeLinecap="round" />
    </g>
  );
}

const SITES: BuiltSite[] = [
  {
    key: "weather",
    live: true,
    look: "rounded-full bg-linear-to-b from-[#12549f] to-[#2f78c0] font-['Archivo'] font-bold text-white",
    picture: (
      <Picture width={38}>
        <circle cx="16" cy="16" r="8" fill="#f7b71d" />
        <path d="M14 32.5a6.8 6.8 0 0 1-.9-13.5 9.6 9.6 0 0 1 18.4 2.2 5.8 5.8 0 0 1-.7 11.3z" fill="#fff" />
      </Picture>
    ),
  },
  {
    key: "money",
    live: true,
    look: "rounded-[3px] bg-[#ffc91f] font-['Archivo'] font-extrabold [font-stretch:125%] text-[#15130c]",
    picture: <img src={note} alt="" width={50} height={26} className="shrink-0" />,
  },
  {
    key: "health",
    live: false,
    look: "rounded-[20px] bg-[#ff7f5c] font-['Figtree'] font-extrabold text-[#2f0d06]",
    picture: (
      <Picture width={50}>
        <Person x={9} skin="#f6cfae" hair="#e2a93b" top="#3a6fd8" />
        <Person x={41} skin="#dba277" hair="#dcdde2" top="#ffffff" />
        <Person x={25} skin="#74472f" hair="#1d1716" top="#0f8a5f" />
      </Picture>
    ),
  },
  {
    key: "homes",
    live: false,
    look: "rounded-xl bg-[#2563e0] font-['Gabarito'] font-extrabold text-white",
    picture: (
      <Picture width={46}>
        <path d="M23 16L45 27L23 38L1 27Z" fill="#fdebd0" />
        <path d="M1 27L23 38V41L1 30ZM45 27L23 38V41L45 30Z" fill="#14204a" opacity="0.35" />
        <path d="M23 19L39 27L23 35L7 27Z" fill="#e0a45c" />
        <path d="M7 27V13L23 5V19Z" fill="#c3c9e2" />
        <path d="M23 5L39 13V27L23 19Z" fill="#eef0fa" />
        <path d="M7 13L23 5L39 13" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M28 12.4L34 15.4V21L28 18Z" fill="#7cc4f0" />
        <path d="M10.5 26.5L18 22.7L24 25.7L16.5 29.5Z" fill="#ffc531" />
        <path d="M10.5 26.5V24.2L18 20.4V22.7Z" fill="#d8402a" />
        <path d="M27 27.5L31.5 25.3L35 27L30.5 29.3Z" fill="#fff" />
      </Picture>
    ),
  },
  {
    key: "trips",
    live: false,
    look: "rounded-[14px] bg-linear-to-b from-[#8fd0ee] to-[#b9e1f1] font-['Caprasimo'] text-[#14314a]",
    picture: (
      <Picture width={52}>
        <circle cx="10" cy="11" r="5.5" fill="#fffaf0" />
        <ellipse cx="26" cy="58" rx="46" ry="28" fill="#79b043" />
        <ellipse cx="26" cy="61.5" rx="46" ry="28" fill="#474650" />
        <path d="M2 37.6Q26 31.4 50 37.6" fill="none" stroke="#fff" strokeWidth="1" strokeDasharray="4 3.5" />
        <path d="M44.5 31V24" stroke="#7a4a2a" strokeWidth="1.6" />
        <circle cx="44.5" cy="21" r="5" fill="#3f7d3a" />
        <rect x="19" y="14.6" width="13" height="2" rx="1" fill="#fff" />
        <path d="M14 29.5V24Q14 22.4 16 22.2L18.5 17.6Q19 16.6 20.2 16.6H31.8Q33.2 16.6 33.6 17.8L35.2 22.2Q37 22.4 37 24.2V29.5Z" fill="#d93a25" />
        <path d="M18.6 22.2L20.7 18.4H25V22.2ZM26.6 18.4H31.7L33.1 22.2H26.6Z" fill="#17324a" />
        <circle cx="19.5" cy="29.8" r="3.1" fill="#1c1c22" />
        <circle cx="31.5" cy="29.8" r="3.1" fill="#1c1c22" />
        <circle cx="19.5" cy="29.8" r="1.2" fill="#e9e4da" />
        <circle cx="31.5" cy="29.8" r="1.2" fill="#e9e4da" />
      </Picture>
    ),
  },
  {
    key: "parliament",
    live: false,
    look: "rounded-lg bg-[#4b1522] font-['Schibsted_Grotesk'] font-extrabold text-white",
    picture: (
      <Picture width={46}>
        <path d="M5 40A18 18 0 0 1 41 40" fill="none" stroke="#f1d9b5" strokeWidth="3" />
        <g fill="none" strokeWidth="5" strokeDasharray="4.4 1.6">
          <path d="M11 40A12 12 0 0 1 17 29.6" stroke="#ef6d9a" />
          <path d="M17 29.6A12 12 0 0 1 29 29.6" stroke="#f58220" />
          <path d="M29 29.6A12 12 0 0 1 35 40" stroke="#3d55b8" />
        </g>
        <path d="M18.5 41V36.5Q18.5 32 23 32T27.5 36.5V41Z" fill="#ffc531" />
        <circle cx="23" cy="29.5" r="4.2" fill="#f6cfae" />
        <path d="M29 36V16" stroke="#f1d9b5" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="29" cy="11.5" r="7.5" fill="#17864a" stroke="#fff" strokeWidth="1.5" />
        <path d="M25.6 11.7L28.2 14.2L32.6 9.2" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </Picture>
    ),
  },
];

const LIVE = SITES.filter((site) => site.live);

/** The strip above the header: a button for each site built on this data, dressed as the site it opens. Where they do not fit side by side, the row scrolls sideways. */
export function SiteButtons() {
  return (
    <aside aria-labelledby="built-sites" className="border-b border-kumo-line bg-kumo-tint">
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-center gap-x-4 gap-y-1.5 px-4 py-2 sm:px-6 lg:flex-row">
        <p id="built-sites" className="text-sm font-medium whitespace-nowrap text-kumo-default">
          {SHELL.tryToo}
        </p>
        <ul className="-mx-4 -my-1 flex max-w-[100vw] justify-center-safe gap-2 self-stretch overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-1">
          {LIVE.map(({ key, look, picture }) => (
            <li key={key} className="shrink-0">
              <a
                href={`https://${SHELL.sites[key].host}/`}
                className={`flex h-10 items-center justify-center gap-1.5 overflow-hidden px-3 text-[15px] leading-none whitespace-nowrap no-underline transition-transform hover:-translate-y-0.5 motion-reduce:transform-none ${look}`}
              >
                {picture}
                {SHELL.sites[key].name}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
