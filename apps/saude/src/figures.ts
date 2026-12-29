// The drawings. Every colour is a variable, so a figure that does not count can fade into its poster (.off in style.css).
const SKIN = { a: "#f6cfae", b: "#dba277", c: "#a86d47", d: "#74472f" };

type Prop = "phone" | "paper" | "sling" | "book" | "cup" | "cane" | "bag" | "bandage" | "calendar" | "rest" | "back" | "cigarette";

interface Person {
  skin: keyof typeof SKIN;
  hair: string;
  top: string;
  low: string;
  style: keyof typeof HAIR;
  prop: Prop;
  glasses?: boolean;
  beard?: boolean;
  capColour?: string;
}

const PEOPLE: Person[] = [
  { skin: "a", hair: "#7a4524", top: "#0f8a5f", low: "#2b3f66", style: "bob", prop: "phone" },
  { skin: "b", hair: "#dcdde2", top: "#ffffff", low: "#6b4a3a", style: "bald", glasses: true, prop: "paper" },
  { skin: "d", hair: "#1d1716", top: "#e8483b", low: "#27406e", style: "curls", prop: "sling" },
  { skin: "a", hair: "#e2a93b", top: "#3a6fd8", low: "#30303a", style: "tail", prop: "book" },
  { skin: "c", hair: "#221a18", top: "#f08a24", low: "#3d4a5c", style: "short", beard: true, prop: "cup" },
  { skin: "a", hair: "#eceaf0", top: "#8b4fc0", low: "#4a3a5e", style: "bun", glasses: true, prop: "cane" },
  { skin: "b", hair: "#3a2418", top: "#ffffff", low: "#1f7a72", style: "cap", capColour: "#e8483b", prop: "phone" },
  { skin: "a", hair: "#b5482a", top: "#17325c", low: "#8a5a3c", style: "long", prop: "bag" },
  { skin: "d", hair: "#1d1716", top: "#f2b4c8", low: "#3a3f55", style: "bun", prop: "paper" },
  { skin: "b", hair: "#4a3021", top: "#2f9fc4", low: "#33363f", style: "short", prop: "bandage" },
];

/** The hair over the face and, when there is some, the hair behind the head. */
const HAIR = {
  bob: ["M34 62Q28 20 60 20T86 62Q80 70 78 56L77 42Q58 44 48 36L43 44L42 58Q40 70 34 62Z"],
  bald: ["M37 56Q33 42 41 36Q40 46 42 54ZM83 56Q87 42 79 36Q80 46 78 54Z"],
  curls: ["M39 48a10 10 0 0 1-2-15a11 11 0 0 1 11-12a13 13 0 0 1 22-1a11 11 0 0 1 12 11a10 10 0 0 1-1 17Q76 38 60 37T39 48Z"],
  tail: ["M38 50Q34 22 60 21T82 50Q78 36 62 36Q48 38 38 50Z", "M78 30Q100 32 95 62Q92 74 86 76Q90 56 78 42Z"],
  short: ["M38 48Q34 20 60 20T82 48L78 38Q60 40 50 33L42 39Z"],
  bun: ["M38 50Q34 24 60 24T82 50Q76 36 60 36T38 50Z", "M48 20a12 11 0 1 1 24 0a12 9 0 1 1-24 0Z"],
  cap: ["M39 50L41 40H79L81 50L83 38H37Z"],
  long: ["M32 92Q28 20 60 20T88 92Q80 96 76 90L78 46Q60 42 52 34L42 46L44 90Q38 96 32 92Z"],
} satisfies Record<string, [string, string?]>;

const line = (d: string, colour: string, width: number): string =>
  `<path d="${d}" fill="none" stroke="var(--${colour})" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d: string, colour: string): string => `<path d="${d}" fill="var(--${colour})"/>`;
const dot = (x: number, y: number, r: number, colour: string): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--${colour})"/>`;

function head(p: Person): string {
  const [front, behind] = HAIR[p.style];
  return `<g class="head">${behind ? fill(behind, "hair") : ""}
    ${dot(38, 51, 4.5, "skin")}${dot(82, 51, 4.5, "skin")}
    <rect x="39" y="25" width="42" height="50" rx="21" fill="var(--skin)"/>
    ${p.beard ? fill("M39 52Q41 60 50 60Q60 56 70 60Q79 60 81 52V56Q80 79 60 79T39 56Z", "hair") : ""}
    ${fill(front, "hair")}
    ${p.style === "cap" ? fill("M37 41Q36 18 60 18T83 41Q92 41 97 46H37Z", "cap") : ""}
    <g class="eyes">${dot(51, 50, 2.6, "face")}${dot(69, 50, 2.6, "face")}</g>
    ${p.glasses ? '<g fill="none" stroke="var(--face)" stroke-width="2"><circle cx="51" cy="50" r="7"/><circle cx="69" cy="50" r="7"/><path d="M58 49h4"/></g>' : ""}
    ${line(p.beard ? "M56 66h8" : "M55 64q5 4 10 0", p.beard ? "skin" : "face", 2.2)}
    ${p.prop === "bandage" ? `<path d="M39 34L81 28V37L39 43Z" fill="var(--white)"/>` : ""}
  </g>`;
}

/** Both hands, and what they hold; `base` is where the floor is. */
const HOLD = {
  phone: () =>
    arms("M31 104L25 134L52 140", "M89 104L95 134L70 141") +
    `<rect x="51" y="122" width="16" height="25" rx="3" fill="var(--face)"/>` +
    dot(52, 141, 7, "skin") +
    dot(68, 142, 7, "skin"),
  paper: () =>
    arms("M31 104L22 132L34 136", "M89 104L98 132L86 136") +
    fill("M31 112L60 118L89 112V148L60 154L31 148Z", "white") +
    line("M60 118V154M37 122L54 125M37 130L54 133M66 125L83 122M66 133L83 130", "dim", 2.4) +
    dot(31, 136, 7, "skin") +
    dot(89, 136, 7, "skin"),
  book: () => arms("M31 104L24 134L42 144", "M89 104L96 134L78 144") + fill("M40 126L60 131L80 126V149L60 154L40 149Z", "cap") + dot(41, 145, 7, "skin") + dot(79, 145, 7, "skin"),
  sling: () => fill("M44 86L52 84L88 146Q62 158 32 146Z", "white") + arms("", "M89 104L95 136L84 152") + dot(38, 140, 7, "skin") + dot(83, 153, 7, "skin"),
  cup: () => arms("M31 104L23 136L38 152", "M89 104L96 132L72 132") + fill("M56 114H72L70 136H58Z", "white") + dot(72, 129, 7, "skin") + dot(39, 153, 7, "skin"),
  cane: (base) =>
    line(`M82 132Q82 122 91 122T100 132V${base}`, "dim", 5) + arms("M31 104L23 136L40 152", "M89 104L98 126L88 134") + dot(41, 153, 7, "skin") + dot(86, 133, 7, "skin"),
  bag: () =>
    arms("M31 104L24 136L46 142", "M89 104L96 136L74 142") +
    `<path d="M50 136Q50 122 60 122T70 136" fill="none" stroke="var(--cap)" stroke-width="4"/>` +
    `<rect x="40" y="134" width="40" height="27" rx="5" fill="var(--cap)"/>` +
    dot(47, 141, 7, "skin") +
    dot(73, 141, 7, "skin"),
  calendar: () =>
    arms("M31 104L24 134L40 146", "M89 104L96 134L80 146") +
    `<g class="mark"><rect x="36" y="106" width="48" height="46" rx="5" fill="var(--white)"/><path d="M36 119V111Q36 106 41 106H79Q84 106 84 111V119Z" fill="var(--cap)"/>${line("M53 128L67 143M67 128L53 143", "cap", 4.5)}</g>` +
    dot(38, 147, 7, "skin") +
    dot(82, 147, 7, "skin"),
  rest: () => arms("M31 104L23 138L27 164", "M89 104L97 138L93 164") + dot(27, 168, 7, "skin") + dot(93, 168, 7, "skin"),
  back: () => arms("M31 104L14 132L36 152", "M89 104L106 132L84 152") + line("M20 158L10 162L18 168L6 174M100 158L110 162L102 168L114 174", "cap", 4.5),
  cigarette: () =>
    arms("M31 104L23 138L27 164", "M89 104L102 122L84 84") +
    dot(27, 168, 7, "skin") +
    dot(83, 80, 7, "skin") +
    line("M70 68L88 73", "white", 4.5) +
    line("M88 73L92 74", "ember", 4.5) +
    `<g class="smoke">${line("M98 68Q92 60 98 52T98 36Q93 28 98 20", "puff", 4)}</g>`,
  bandage: () => arms("M31 104L22 136L42 150", "M89 104L98 136L78 150") + dot(43, 151, 7, "skin") + dot(77, 151, 7, "skin"),
} satisfies Record<Prop, (base: number) => string>;
const arms = (a: string, b: string): string => (a && line(a, "sleeve", 15)) + line(b, "sleeve", 15);

const colours = (p: Person): string =>
  `--skin:${SKIN[p.skin]};--hair:${p.hair};--top:${p.top};--sleeve:color-mix(in srgb,${p.top} 86%,#1a1030);--low:${p.low};--cap:${p.capColour ?? "#c5352b"}`;
const figure = (box: string, style: string, body: string, i: number): string => `<svg viewBox="${box}" style="${style};--wait:${-i * 0.73}s" aria-hidden="true">${body}</svg>`;

const personAt = (i: number): Person => {
  const person = PEOPLE[i % PEOPLE.length];
  if (!person) throw new Error(`There is no person ${i}`);
  return person;
};

/** In a waiting room; `examined`, with a stethoscope on the chest. */
export function sitting(i: number, examined = false): string {
  const p = personAt(examined ? i * 7 + 6 : i);
  return figure(
    "0 8 120 222",
    colours(p),
    `
    <rect x="20" y="96" width="80" height="84" rx="12" fill="var(--chair)"/>
    ${line("M26 178V222M94 178V222", "chair", 6)}
    <rect x="14" y="166" width="92" height="14" rx="7" fill="var(--chair)"/>
    ${line("M46 172V212", "low", 19)}${line("M74 172V212", "low", 19)}
    <rect x="30" y="150" width="60" height="30" rx="14" fill="var(--low)"/>
    ${fill("M33 225Q33 211 46 211T57 225ZM63 225Q63 211 74 211T87 225Z", "shoe")}
    <g class="breath"><rect x="52" y="66" width="16" height="24" rx="7" fill="var(--skin)"/>
    ${fill("M27 108Q28 87 49 83Q60 92 71 83Q92 87 93 108L90 162H30Z", "top")}
    ${head(p)}${examined ? HOLD.bandage() + `<g class="mark">` + line("M60 122Q60 148 86 140T112 108Q114 84 126 78", "face", 4) + `<circle cx="60" cy="118" r="10" fill="var(--white)"/><circle cx="60" cy="118" r="5" fill="var(--dim)"/></g>` : HOLD[p.prop](222)}</g>`,
    i,
  );
}

// What a whole poster's people have in common, drawn over each of them: in front of the chest, above the head or below the feet.
interface Scene {
  /** Whom the row starts with. */
  shift: number;
  prop: Prop;
  over?: string;
  under?: string;
}

const SCENES = {
  consultation: { shift: 0, prop: "calendar" },
  family: {
    shift: 7,
    prop: "rest",
    over: `<path d="M66 -34H110Q118 -34 118 -26V-2Q118 6 110 6H92L82 16V6H66Q58 6 58 -2V-26Q58 -34 66 -34Z" fill="var(--white)"/><path d="M88 -28V0M74 -14H102" stroke="var(--cap)" stroke-width="8"/>`,
  },
  weight: {
    shift: 2,
    prop: "rest",
    under: `<rect x="12" y="288" width="96" height="20" rx="7" fill="var(--white)"/><path d="M46 299a14 11 0 0 1 28 0Z" fill="var(--dim)"/><path d="M60 298L66 291" stroke="var(--face)" stroke-width="2.4" stroke-linecap="round"/>`,
  },
  back: { shift: 9, prop: "back" },
  smoke: { shift: 4, prop: "cigarette" },
} satisfies Record<string, Scene>;
export type SceneName = keyof typeof SCENES;
export const isScene = (key: string): key is SceneName => key in SCENES;

/** What someone who only stands there holds instead of what needs a seat. */
function standingProp(prop: Prop): Prop {
  if (prop === "sling") return "bag";
  return prop === "bandage" ? "cup" : prop;
}

/** `counts` is false for someone the poster is not about, who then only stands there. */
export function standing(i: number, name?: SceneName, counts = true): string {
  const scene: Scene | undefined = name && SCENES[name];
  const { over = "", under = "" } = scene ?? {};
  const p = { ...personAt(i * 3 + (scene?.shift ?? 5)) };
  if (scene) p.capColour = "#d8342b";
  const own = standingProp(p.prop);
  const prop = scene ? (counts ? scene.prop : "rest") : own;
  const box = over ? "0 -36 120 326" : under ? "0 8 120 302" : "0 8 120 282";
  return figure(
    box,
    colours(p),
    `${under}<g class="mark">${over}</g>
    ${line("M47 168V270", "low", 23)}${line("M73 168V270", "low", 23)}
    <rect x="33" y="150" width="54" height="40" rx="12" fill="var(--low)"/>
    ${fill("M31 288Q31 272 47 272T59 288ZM61 288Q61 272 73 272T89 288Z", "shoe")}
    <g class="breath"><rect x="52" y="66" width="16" height="24" rx="7" fill="var(--skin)"/>
    ${fill("M27 108Q28 87 49 83Q60 92 71 83Q92 87 93 108L89 170H31Z", "top")}
    ${head({ ...p, prop })}${HOLD[prop](286)}</g>`,
    i,
  );
}

export function bed(i: number, taken: boolean, extra: boolean): string {
  const p = personAt(i * 7 + 3);
  const blanket = extra ? "#ff8a3c" : "#ffffff";
  return figure(
    "0 0 240 150",
    `${colours(p)};--blanket:${blanket}`,
    `
    ${extra ? line("M34 106L200 134M200 106L34 134", "frame", 6) : line("M16 40V138M224 74V138", "frame", 9)}
    ${dot(34, 140, 8, "frame")}${dot(206, 140, 8, "frame")}
    <rect x="14" y="100" width="212" height="14" rx="6" fill="var(--frame)"/>
    <rect x="20" y="82" width="202" height="22" rx="9" fill="var(--sheet)"/>
    <rect x="24" y="64" width="54" height="23" rx="11" fill="var(--pillow)"/>
    ${
      taken
        ? `<g class="breath">
      <g transform="translate(20 110) rotate(-90) scale(.92)"><g transform="translate(18 -4)"><rect x="39" y="25" width="42" height="50" rx="21" fill="var(--skin)"/>${fill(HAIR.short[0], "hair")}
        ${line("M47 51q4 3 8 0M65 51q4 3 8 0", "face", 2.4)}${line("M55 64q5 3 10 0", "face", 2.2)}</g></g>
      ${fill("M88 104V70Q90 50 112 49Q140 46 156 56Q180 48 198 58Q222 62 222 82V104Z", "blanket")}
      ${line("M100 104V70Q101 60 112 60", "fold", 4)}</g>`
        : ""
    }`,
    i,
  );
}

export function baby(i: number): string {
  const p = personAt(i * 3 + 1);
  const wrap = ["#ffd23f", "#4fb3e8", "#ffffff", "#7ccf8a", "#ff8a5c"][i % 5];
  return figure(
    "0 0 120 160",
    `${colours(p)};--wrap:${wrap};--hat:color-mix(in srgb,${wrap} 82%,#5a2a60)`,
    `<g class="rock">
    ${fill("M16 86Q14 44 60 42T104 86Q106 154 60 155Q14 154 16 86Z", "wrap")}
    <circle cx="60" cy="58" r="31" fill="var(--skin)"/>
    ${fill("M27 56Q26 18 60 18T93 56Q60 40 27 56Z", "hat")}${dot(60, 15, 8, "hat")}
    ${line("M43 62q5 4 10 0M67 62q5 4 10 0", "face", 2.8)}${line("M55 75q5 3 10 0", "face", 2.6)}
    ${dot(41, 71, 5, "blush")}${dot(79, 71, 5, "blush")}
    ${fill("M16 88Q50 90 100 120Q92 154 60 155Q14 154 16 88Z", "hat")}
    ${fill("M104 88Q70 92 20 122Q28 154 60 155Q106 154 104 88Z", "wrap")}</g>`,
    i,
  );
}
