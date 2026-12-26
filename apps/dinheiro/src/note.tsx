import { type CSSProperties, useSyncExternalStore } from "react";
import { Link } from "./router.tsx";
import { layout, outOfHundred, type Part, type Piece } from "./share.ts";
import { euros, readable, shortEuros } from "./text.ts";

const wide = matchMedia("(min-width: 46rem)");
function onWidth(listener: () => void): () => void {
  wide.addEventListener("change", listener);
  return () => wide.removeEventListener("change", listener);
}

/**
 * A 100-euro note cut by who the money went to, or came from: `out` has the note on the left and the names after it,
 * `in` has the names first and the note where their parts come together. It is a drawing, not any real note.
 */
export function Note({ parts, direction, kind }: { parts: Part[]; direction: "out" | "in"; kind: "support" | "contract" }) {
  const isWide = useSyncExternalStore(onWidth, () => wide.matches);
  const noteWidth = isWide ? 210 : 104;
  const width = noteWidth + (isWide ? 150 : 52);
  const noteHeight = parts.length < 3 ? 260 : 440;
  const shares = outOfHundred(parts.map((part) => part.amount));
  const { pieces, height } = layout(
    parts.map((part) => part.amount),
    noteHeight,
  );
  const noteLeft = direction === "out" ? 0 : width - noteWidth;
  const across = (x: number): number => (direction === "out" ? x : width - x);
  const id = `${kind}-${direction}`;
  return (
    <div className={`cut cut-${direction} cut-${kind}`} style={{ blockSize: height }}>
      <svg width={width} height={height} aria-hidden="true">
        <defs>
          <g id={`note-${id}`}>
            <Engraving width={noteWidth} height={noteHeight} />
          </g>
          {pieces.map((piece, index) => (
            <clipPath key={index} id={`piece-${id}-${index}`}>
              <rect x="0" y={piece.from} width={noteWidth} height={Math.max(piece.height, 1.5)} />
            </clipPath>
          ))}
        </defs>
        {pieces.map((piece, index) => {
          const thick = Math.max(Math.min(piece.height, piece.rowHeight - 20), 1.5);
          const middle = piece.rowTop + piece.rowHeight / 2;
          const near = across(noteWidth + 3);
          const far = across(width);
          const bend = across((noteWidth + width) / 2);
          const bottom = piece.top + Math.max(piece.height, 1.5);
          return (
            <path
              key={index}
              className="ribbon"
              style={delay(index)}
              d={`M${near} ${piece.top}C${bend} ${piece.top} ${bend} ${middle - thick / 2} ${far} ${middle - thick / 2}V${middle + thick / 2}C${bend} ${middle + thick / 2} ${bend} ${bottom} ${near} ${bottom}Z`}
            />
          );
        })}
        <g transform={`translate(${noteLeft} 0)`}>
          {pieces.map((piece, index) => (
            <g key={index} transform={`translate(0 ${piece.top - piece.from})`}>
              <g className="piece" style={closed(piece, pieces[0])}>
                <use href={`#note-${id}`} clipPath={`url(#piece-${id}-${index})`} />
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
            <li key={part.key} style={{ blockSize: pieces[index]?.rowHeight, ...delay(index) }}>
              {part.href ? <Link href={part.href}>{content}</Link> : <div>{content}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** How far a piece moves back to close the note: the cut opens from there. */
function closed(piece: Piece, first: Piece | undefined): CSSProperties {
  // SAFETY: React writes custom properties as they are; its types do not list them.
  return { "--whole": `${(first?.top ?? 0) + piece.from - piece.top}px` } as CSSProperties;
}

const delay = (index: number): CSSProperties => ({ animationDelay: `${450 + index * 90}ms` });

/** Fine lines that cross as an engraver's do, so that a piece of the note still looks like a piece of a note. */
function Engraving({ width, height }: { width: number; height: number }) {
  const inset = width * 0.07;
  return (
    <>
      <rect width={width} height={height} className="note-paper" />
      {Array.from({ length: 9 }, (_, line) => (
        <path key={line} d={wave(width, height, line)} className="note-line" />
      ))}
      <path d={rosette(width / 2, height / 2, width * 0.43)} className="note-rosette" />
      <rect x={inset} y={inset} width={width - inset * 2} height={height - inset * 2} className="note-frame" />
      <text x={width / 2} y={height / 2} transform={`rotate(-90 ${width / 2} ${height / 2})`} fontSize={width * 0.62} className="note-value">
        100
      </text>
      <text x={width / 2} y={inset + width * 0.21} fontSize={width * 0.17} className="note-corner">
        100 €
      </text>
      <text x={width / 2} y={height - inset - width * 0.09} fontSize={width * 0.17} className="note-corner">
        100 €
      </text>
    </>
  );
}

function wave(width: number, height: number, line: number): string {
  const points: string[] = [];
  for (let y = 0; y <= height; y += 6) {
    const angle = (y / height) * Math.PI * 6 + (line * Math.PI) / 4.5;
    points.push(`${(width / 2 + Math.sin(angle) * width * 0.46 * Math.cos(angle / 7 + line / 5)).toFixed(1)} ${y}`);
  }
  return `M${points.join("L")}`;
}

function rosette(x: number, y: number, radius: number): string {
  const points: string[] = [];
  for (let step = 0; step <= 720; step += 1) {
    const angle = (step / 720) * Math.PI * 14;
    const reach = radius * (0.72 + 0.28 * Math.cos((angle * 17) / 7));
    points.push(`${(x + Math.cos(angle) * reach).toFixed(1)} ${(y + Math.sin(angle) * reach).toFixed(1)}`);
  }
  return `M${points.join("L")}Z`;
}
