import { type CSSProperties, useSyncExternalStore } from "react";
import { Link } from "./router.tsx";
import { layout, NAMED, outOfHundred, type Part } from "./share.ts";
import { t } from "./messages.ts";
import { euros, readable } from "./text.ts";

const WIDE = matchMedia("(min-width: 46rem)");
/** Ten themes side by side need more room than six names. */
const WIDER = matchMedia("(min-width: 60rem)");
const NARROW = matchMedia("(max-width: 23rem)");
function onWidth(listener: () => void): () => void {
  const queries = [WIDE, WIDER, NARROW];
  for (const query of queries) query.addEventListener("change", listener);
  return () => {
    for (const query of queries) query.removeEventListener("change", listener);
  };
}

/** The size of a 100-euro note, in millimetres. */
const NOTE = { length: 147, width: 77 };
/** The drawing's width when the note lies down; it is scaled to the page. */
const LYING_ROOM = 896;
/** The room a theme of two lines needs beside a standing note. */
const SHORT_ROW = 72;

/**
 * A 100-euro note, whole, with a ribbon for each one the money went to or came from, as wide as its share. On a wide screen it lies, with the names in columns; on a
 * phone it stands, with the names in rows. `out` has the note first and the names after it, `in` the other way round.
 */
export function Note({ parts, direction }: { parts: Part[]; direction: "out" | "in" }) {
  /** Themes, which are more and shorter than names. */
  const many = parts.length > NAMED + 1;
  const lying = useSyncExternalStore(onWidth, () => (many ? WIDER : WIDE).matches);
  const narrow = useSyncExternalStore(onWidth, () => NARROW.matches);
  const noteLength = lying ? 590 : narrow ? 240 : 320;
  const noteWidth = (noteLength * NOTE.width) / NOTE.length;
  const depth = noteWidth + (lying ? 92 : 40);
  const shares = outOfHundred(parts.map((part) => part.amount));
  const { pieces, length } = layout(
    parts.map((part) => part.amount),
    noteLength,
    lying ? LYING_ROOM : undefined,
    many ? SHORT_ROW : undefined,
  );
  const across = (depthFromNote: number): number => (direction === "out" ? depthFromNote : depth - depthFromNote);
  /** A point, from how far it is along the note and how deep. */
  const at = (along: number, deep: number): string => (lying ? `${along} ${across(deep)}` : `${across(deep)} ${along}`);
  const [width, height] = lying ? [length, depth] : [depth, length];
  const noteDepth = direction === "out" ? 0 : depth - noteWidth;
  const noteStart = pieces[0]?.start ?? 0;
  return (
    <figure>
      <div className={`cut cut-${direction} ${lying ? "cut-lying" : "cut-standing"} ${many ? "cut-many" : ""}`}>
        <svg width={lying ? "100%" : width} height={lying ? undefined : height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <pattern id="waived" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="3.5" height="7" />
          </pattern>
          {pieces.map((piece, index) => {
            const half = Math.max(Math.min(piece.length, piece.slotLength - 20), 1.5) / 2;
            const middle = piece.slotStart + piece.slotLength / 2;
            const near = noteWidth + 3;
            const bend = (noteWidth + depth) / 2;
            // The ribbons leave the note a hair apart, so that each can be told from the next.
            const end = piece.start + Math.max(piece.length - 3, 1.5);
            return (
              <path
                key={index}
                className={parts[index]?.waived ? "ribbon ribbon-waived" : "ribbon"}
                style={delay(index)}
                d={`M${at(piece.start, near)}C${at(piece.start, bend)} ${at(middle - half, bend)} ${at(middle - half, depth)}L${at(middle + half, depth)}C${at(middle + half, bend)} ${at(end, bend)} ${at(end, near)}Z`}
              />
            );
          })}
          <image
            href="/nota-100-proposta-bce.jpg"
            width={noteLength}
            height={noteWidth}
            transform={lying ? `translate(${noteStart} ${noteDepth})` : `translate(${noteDepth} ${noteStart + noteLength}) rotate(-90)`}
          />
        </svg>
        <ol>
          {parts.map((part, index) => {
            const share = shares[index] ?? 0;
            const content = (
              <>
                <strong className="part-share" title={euros(part.amount)}>
                  {share === 0 ? t.underOneEuro : t.wholeEuros(share)}
                </strong>
                <span className="part-name" lang={part.own ? undefined : "pt"}>
                  {part.own ? part.name : readable(part.name)}
                </span>
              </>
            );
            return (
              <li key={part.key} style={{ blockSize: lying ? undefined : pieces[index]?.slotLength, ...delay(index) }}>
                {part.href ? <Link href={part.href}>{content}</Link> : <div>{content}</div>}
              </li>
            );
          })}
        </ol>
      </div>
    </figure>
  );
}

const delay = (index: number): CSSProperties => ({ animationDelay: `${450 + index * 90}ms` });
