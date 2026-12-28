import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type Say } from "./App.tsx";
import { type Baked, type Count, PARTIES, type Vote, countOf } from "./data.ts";
import { type Language, dateIn, resultIn } from "./language.ts";

const plain = (text: string): string => text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();
const PAGE = 40;
const CLOSE = 12;

type Kind = "all" | "close" | "split" | "final";

interface Row {
  vote: Vote;
  text: string;
  words: string;
  count: Count;
  date: string;
  authors: string;
}

/** Every plenary vote, newest first, to search and to open in the chamber. */
export const Archive = ({ data, say, language, open, close }: { data: Baked; say: Say; language: Language; open: (id: string) => void; close: () => void }): ReactNode => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [shown, setShown] = useState(PAGE);
  useEffect(() => dialog.current?.showModal(), []);

  const rows = useMemo<Row[]>(() => {
    const sizes = data.sittings.map((sitting) => PARTIES.map((_, party) => data.people.filter((person, index) => person.party === party && sitting.roll[index] !== ".").length));
    return data.votes.toReversed().map((vote) => {
      const initiative = data.initiatives[vote.initiative];
      const text = vote.description ?? initiative?.title ?? "";
      const authors = initiative?.authors ?? "";
      return {
        vote,
        text,
        authors,
        words: plain(`${text} ${initiative?.title} ${authors} ${initiative?.type}`),
        count: countOf(vote, sizes[vote.sitting] ?? []),
        date: data.sittings[vote.sitting]?.date ?? "",
      };
    });
  }, [data]);

  const found = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return rows.filter(
      (row) =>
        words.every((word) => row.words.includes(word)) &&
        (kind === "all" ||
          (kind === "close" && row.vote.positions !== "" && Math.abs(row.count.F - row.count.C) <= CLOSE) ||
          (kind === "split" && row.vote.splits !== undefined) ||
          (kind === "final" && row.vote.phase === "Votação final global")),
    );
  }, [rows, query, kind]);

  const kinds: [Kind, string][] = [
    ["all", say("Todas", "All")],
    ["close", say("À justa", "Close calls")],
    ["split", say("Bancadas divididas", "Split parties")],
    ["final", say("Votação final", "Final votes")],
  ];
  return (
    <dialog ref={dialog} onClose={close} aria-label={say("Todas as votações", "Every vote")}>
      <div className="bar">
        <input
          id="search"
          type="search"
          value={query}
          placeholder={say("Procurar: rendas, creches, IRS…", "Search in Portuguese: rendas, creches…")}
          aria-label={say("Procurar votações", "Search votes")}
          onChange={(event) => {
            setQuery(event.target.value);
            setShown(PAGE);
          }}
        />
        <button type="button" onClick={close}>
          {say("Fechar", "Close")}
        </button>
      </div>
      <div className="kinds">
        {kinds.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => {
              setKind(value);
              setShown(PAGE);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="small">
        {found.length.toLocaleString(language === "en" ? "en-GB" : "pt-PT")} {found.length === 1 ? say("votação", "vote") : say("votações", "votes")}
      </p>
      <ul>
        {found.slice(0, shown).map(({ vote, text, count, date, authors }) => (
          <li key={vote.id}>
            <button type="button" onClick={() => open(vote.id)}>
              <span lang="pt">{text}</span>
              <span className="small">
                <b className={vote.result}>{resultIn(vote.result, language)}</b> · {authors} · {dateIn(date, language)}
              </span>
              <span className="thin">
                <i className="F" style={{ flexGrow: count.F }} />
                <i className="A" style={{ flexGrow: count.A }} />
                <i className="C" style={{ flexGrow: count.C }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {found.length === 0 && <p>{say("Nada com essas palavras.", "Nothing with those words.")}</p>}
      {found.length > shown && (
        <button type="button" className="more" onClick={() => setShown(shown + PAGE)}>
          {say("Mostrar mais", "Show more")}
        </button>
      )}
      <p className="small source">
        {say(
          `Dados: Assembleia da República, Dados Abertos, através do open-data.pt. Votos até ${dateIn(rows[0]?.date ?? "", language)}. Dentro de cada bancada, o lugar de cada pessoa é ilustrativo.`,
          `Data: Assembleia da República, Dados Abertos, through open-data.pt. Votes up to ${dateIn(rows[0]?.date ?? "", language)}. Within each group, who sits where is illustrative.`,
        )}
      </p>
    </dialog>
  );
};
