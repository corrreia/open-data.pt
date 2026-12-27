import { type CSSProperties, useSyncExternalStore } from "react";
import { Engraving, NOTE } from "./engraving.tsx";
import { Link } from "./router.tsx";
import { layout, outOfHundred, type Part, type Piece } from "./share.ts";
import { euros, readable, shortEuros } from "./text.ts";

const wide = matchMedia("(min-width: 46rem)");
function onWidth(listener: () => void): () => void {
  wide.addEventListener("change", listener);
  return () => wide.removeEventListener("change", listener);
}

/** The drawing's width when the note lies down; it is scaled to the page. */
const LYING_ROOM = 896;

/**
 * A 100-euro note cut by who the money went to, or came from. On a wide screen it lies, with the names in columns; on a
 * phone it stands, with the names in rows. `out` has the note first and the names after it, `in` the other way round.
 */
export function Note({ parts, direction, kind }: { parts: Part[]; direction: "out" | "in"; kind: "support" | "contract" }) {
  const lying = useSyncExternalStore(onWidth, () => wide.matches);
  const noteLength = lying ? 590 : 320;
  const noteWidth = (noteLength * NOTE.width) / NOTE.length;
  const depth = noteWidth + (lying ? 92 : 40);
  const shares = outOfHundred(parts.map((part) => part.amount));
  const { pieces, length } = layout(
    parts.map((part) => part.amount),
    noteLength,
    lying ? LYING_ROOM : undefined,
  );
  const across = (depthFromNote: number): number => (direction === "out" ? depthFromNote : depth - depthFromNote);
  /** A point, from how far it is along the note and how deep. */
  const at = (along: number, deep: number): string => (lying ? `${along} ${across(deep)}` : `${across(deep)} ${along}`);
  const [width, height] = lying ? [length, depth] : [depth, length];
  const noteDepth = direction === "out" ? 0 : depth - noteWidth;
  const scale = noteLength / NOTE.length;
  const id = `${kind}-${direction}`;
  return (
    <div className={`cut cut-${direction} ${lying ? "cut-lying" : "cut-standing"}`}>
      <svg width={lying ? "100%" : width} height={lying ? undefined : height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <defs>
          <g id={`note-${id}`} transform={lying ? `scale(${scale})` : `translate(0 ${noteLength}) rotate(-90) scale(${scale})`}>
            <Engraving />
          </g>
          {pieces.map((piece, index) => {
            const thick = Math.max(piece.length, 1.5);
            return (
              <clipPath key={index} id={`piece-${id}-${index}`}>
                {lying ? <rect x={piece.from} width={thick} height={noteWidth} /> : <rect y={piece.from} width={noteWidth} height={thick} />}
              </clipPath>
            );
          })}
        </defs>
        {pieces.map((piece, index) => {
          const half = Math.max(Math.min(piece.length, piece.slotLength - 20), 1.5) / 2;
          const middle = piece.slotStart + piece.slotLength / 2;
          const near = noteWidth + 3;
          const bend = (noteWidth + depth) / 2;
          const end = piece.start + Math.max(piece.length, 1.5);
          return (
            <path
              key={index}
              className="ribbon"
              style={delay(index)}
              d={`M${at(piece.start, near)}C${at(piece.start, bend)} ${at(middle - half, bend)} ${at(middle - half, depth)}L${at(middle + half, depth)}C${at(middle + half, bend)} ${at(end, bend)} ${at(end, near)}Z`}
            />
          );
        })}
        <g transform={lying ? `translate(0 ${noteDepth})` : `translate(${noteDepth} 0)`}>
          {pieces.map((piece, index) => (
            <g key={index} transform={lying ? `translate(${piece.start - piece.from} 0)` : `translate(0 ${piece.start - piece.from})`}>
              <g className="piece" style={closed(piece, pieces[0], lying)}>
                <g clipPath={`url(#piece-${id}-${index})`}>
                  <use href={`#note-${id}`} />
                </g>
              </g>
            </g>
          ))}
        </g>
      </svg>
      <ol>
        {parts.map((part, index) => {
          const share = shares[index] ?? 0;
          const content = (
            <>
              <span className="part-share">
                <strong className={share === 0 ? "less" : undefined}>{share === 0 ? "menos de 1 €" : `${share} €`}</strong>{" "}
                <span title={euros(part.amount)}>{shortEuros(part.amount)}</span>
              </span>
              <span className="part-name">{readable(part.name)}</span>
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
  );
}

/** How far a piece moves back to close the note: the cut opens from there. */
function closed(piece: Piece, first: Piece | undefined, lying: boolean): CSSProperties {
  const back = `${(first?.start ?? 0) + piece.from - piece.start}px`;
  // SAFETY: React writes custom properties as they are; its types do not list them.
  return { "--whole": lying ? `${back}, 0` : `0, ${back}` } as CSSProperties;
}

const delay = (index: number): CSSProperties => ({ animationDelay: `${450 + index * 90}ms` });
