/**
 * The note itself: a drawing of ours after the 100-euro note the ECB chose in December 2026, green, with an avocet where a
 * river meets the sea. It copies neither that proposal, whose terms of use forbid altering it, nor a note in circulation.
 * Coordinates are tenths of a millimetre of a real 100-euro note, 147 by 77 mm.
 */
export const NOTE = { length: 1470, width: 770 };

export function Engraving() {
  return (
    <g className="engraving">
      <rect width={NOTE.length} height={NOTE.width} fill="#e6f3df" />
      <path d="M0 0H1470V330C1240 290 1090 372 860 338S420 250 0 330Z" fill="#cfe8cc" />
      <g fill="none" stroke="#2f8f5b" strokeWidth="2.4" opacity="0.55">
        {Array.from({ length: 15 }, (_, line) => (
          <path key={line} d={ripple(26 + line * 19, 15 + line * 0.8, line * 0.5)} />
        ))}
      </g>
      <path d="M0 330C420 250 630 304 860 338S1240 290 1470 330V430C1200 400 1000 470 760 452S260 372 0 430Z" fill="#58ab74" />
      <path d="M0 388C230 338 480 400 700 422S1190 372 1470 398V470C1180 452 960 520 720 506S240 420 0 470Z" fill="#1f7a4c" />
      <path d="M0 452C250 408 500 480 720 492S1190 440 1470 456V770H0Z" fill="#a9d9cf" />
      <g fill="none" stroke="#146a56" strokeWidth="2.6" opacity="0.6">
        {Array.from({ length: 15 }, (_, line) => (
          <path key={line} d={ripple(494 + line * 19, 11 + line * 1.3, 2 + line * 0.42)} />
        ))}
      </g>
      <path d="M520 770C640 690 800 668 960 664S1290 640 1470 676V770Z" fill="#e8dfae" />
      <Rosette x={330} y={410} radius={225} />
      <Avocet />
      <text x="70" y="235" fontSize="225" fill="#0b4f35">
        100
      </text>
      <text x="1400" y="735" fontSize="92" fill="#0b4f35" textAnchor="end">
        100 €
      </text>
      <text x="76" y="725" fontSize="46" fill="#0b4f35" letterSpacing="5">
        SIGA O DINHEIRO
      </text>
    </g>
  );
}

function Avocet() {
  return (
    <g>
      <path
        d="M905 470 888 580 898 690M888 580 890 582M975 474 968 584 992 692M898 690 862 698M898 690 930 700M992 692 958 702M992 692 1026 700"
        fill="none"
        stroke="#4f7f92"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M744 432C790 372 868 340 950 344 1010 346 1046 326 1056 280 1064 236 1060 196 1090 172 1118 150 1160 158 1174 188 1186 220 1160 240 1138 256 1116 276 1122 318 1112 360 1096 436 1022 486 930 484 860 482 800 462 744 432Z"
        fill="#fffef8"
        stroke="#123c2d"
        strokeWidth="5"
      />
      <path d="M1176 190C1160 152 1112 142 1082 170 1054 198 1060 240 1052 284 1066 262 1082 226 1106 210 1130 196 1156 204 1176 190Z" fill="#10231c" />
      <path d="M744 432C800 384 876 362 960 372 900 384 856 402 820 424 794 438 768 440 744 432Z" fill="#10231c" />
      <path d="M826 448C880 412 950 398 1026 406 966 420 916 440 880 466 860 464 842 456 826 448Z" fill="#10231c" />
      <path d="M1174 186C1232 206 1292 206 1352 158 1298 226 1230 232 1168 208Z" fill="#10231c" />
      <circle cx="1138" cy="186" r="7" fill="#fffef8" />
      <circle cx="1139" cy="186" r="4" fill="#10231c" />
    </g>
  );
}

function ripple(y: number, height: number, phase: number): string {
  const points: string[] = [];
  for (let x = 0; x <= NOTE.length; x += 30) points.push(`${x} ${(y + Math.sin(x / 145 + phase) * height * Math.cos(x / 610 + phase / 2)).toFixed(1)}`);
  return `M${points.join("L")}`;
}

/** Fine lines that cross as an engraver's do. */
function Rosette({ x, y, radius }: { x: number; y: number; radius: number }) {
  const points: string[] = [];
  for (let step = 0; step <= 720; step += 1) {
    const angle = (step / 720) * Math.PI * 14;
    const reach = radius * (0.72 + 0.28 * Math.cos((angle * 17) / 7));
    points.push(`${(x + Math.cos(angle) * reach).toFixed(1)} ${(y + Math.sin(angle) * reach).toFixed(1)}`);
  }
  return <path d={`M${points.join("L")}Z`} fill="none" stroke="#0b6b4f" strokeWidth="2.2" opacity="0.6" />;
}
