import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Baked, type Choice, PARTIES, type Vote, agreementBetween, agreementWithYou, ballotOf, baseRoster, countOf, isChoice, load, positionOf, rosterOf } from "./data.ts";
import { type Language, ORIGIN, SITE, dateIn, languageOf, phaseIn, resultIn } from "./language.ts";
import { type Placed, Stage } from "./stage.ts";
import { QUESTIONS } from "./questions.ts";
import { Archive } from "./Archive.tsx";

export type Say = (pt: string, en: string) => string;

type View = { at: "door" } | { at: "question"; index: number } | { at: "vote"; id: string } | { at: "you" } | { at: "party"; party: number };

/** From here on the card stands beside the room instead of under it; styles.css says the same. */
const WIDE = 900;

/** At its own addresses the language is the address; anywhere else the switch changes it in place. */
const ORIGINS: ReadonlySet<string> = new Set(Object.values(ORIGIN));

/** Characters past which a title is set smaller. */
const LONG = 110;
/** Past this it goes under the count, which it would push off the card. */
const SPRAWLING = 300;

const STORE = "parlamento-231";
interface Kept {
  answers: Record<string, Choice>;
  language?: Language;
}
const recall = (): Kept => {
  try {
    // SAFETY: only `keep` below writes this key.
    return { answers: {}, ...(JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<Kept>) };
  } catch {
    return { answers: {} };
  }
};
const keep = (kept: Kept): void => {
  try {
    localStorage.setItem(STORE, JSON.stringify(kept));
  } catch {
    // A browser that keeps nothing still plays.
  }
};

export const short = (party: number): string => PARTIES[party]?.id.replace("-PP", "") ?? "";
const DARK_INK = new Set(["L", "PSD", "IL", "PS", "JPP"]);
const inkOn = (party: number): string => (DARK_INK.has(PARTIES[party]?.id ?? "") ? "#1f0a10" : "#fff");

const Icon = ({ choice }: { choice: Choice }): ReactNode => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="icon">
    <path d={choice === "F" ? "M5 12.5l4.5 4.5L19 7.5" : choice === "C" ? "M6.5 6.5l11 11m0-11l-11 11" : "M6 12h12"} />
  </svg>
);

const CHOICES: readonly Choice[] = ["F", "A", "C"];

export const App = (): ReactNode => {
  const kept = useMemo(recall, []);
  const [data, setData] = useState<Baked>();
  const [failed, setFailed] = useState(false);
  const [language, setLanguage] = useState<Language>(ORIGINS.has(location.origin) ? languageOf(location.hostname) : (kept.language ?? "pt"));
  const [answers, setAnswers] = useState(kept.answers);
  const [view, setView] = useState<View>({ at: "door" });
  const [person, setPerson] = useState<number>();
  const [archive, setArchive] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>(undefined);
  const card = useRef<HTMLElement>(null);
  const top = useRef<HTMLElement>(null);
  const you = useRef<HTMLSpanElement>(null);
  const names = useRef<(HTMLButtonElement | null)[]>([]);
  const other: Language = language === "en" ? "pt" : "en";
  const say: Say = useCallback((pt, en) => (language === "en" ? en : pt), [language]);

  useEffect(() => {
    load().then(setData, () => setFailed(true));
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = SITE[language].title;
    keep({ answers, language });
  }, [answers, language, say]);

  const base = useMemo(() => (data ? baseRoster(data) : []), [data]);
  const votes = useMemo(() => new Map(data?.votes.map((vote) => [vote.id, vote])), [data]);
  const vote = view.at === "vote" ? votes.get(view.id) : view.at === "question" ? votes.get(QUESTIONS[view.index]?.vote ?? "") : undefined;
  const mine = vote ? answers[vote.id] : undefined;
  const revealed = vote !== undefined && (view.at === "vote" || mine !== undefined);
  const sitting = vote && data?.sittings[vote.sitting];
  const roster = useMemo(() => (data && sitting ? rosterOf(data, base, sitting) : base), [data, sitting, base]);
  const sizes = useMemo(() => PARTIES.map((_, party) => roster.filter((index) => data?.people[index]?.party === party).length), [data, roster]);

  const place = useCallback((placed: Placed) => {
    const spots = placed.parties.map((mark, party) => {
      const button = names.current[party];
      return { ...mark, half: (button?.offsetWidth ?? 40) / 2 + 2, tall: (button?.offsetHeight ?? 24) + 2 };
    });
    // Names shoulder each other aside: along the wall in the chamber, whichever way is shorter on the open floor.
    const order = spots.map((_, party) => party).toSorted((a, b) => (spots[a]?.x ?? 0) - (spots[b]?.x ?? 0) || a - b);
    const loose = placed.gathered || placed.width - placed.left < 1000;
    for (let round = 0; round < 60; round += 1) {
      for (let i = 0; i < order.length; i += 1) {
        for (let j = i + 1; j < order.length; j += 1) {
          const a = spots[order[i] ?? 0];
          const b = spots[order[j] ?? 0];
          if (!a || !b) continue;
          const wide = a.half + b.half - Math.abs(b.x - a.x);
          const high = a.tall - Math.abs(b.y - a.y);
          if (wide <= 0 || (high <= 0 && loose)) continue;
          if (loose && high < wide) {
            const push = ((b.y >= a.y ? 1 : -1) * high) / 2;
            a.y -= push;
            b.y += push;
          } else if (loose || j === i + 1) {
            const push = (a.half + b.half - (b.x - a.x)) / 2;
            a.x -= push;
            b.x += push;
          }
        }
      }
      for (const spot of spots) spot.x = Math.min(placed.width - spot.half - 4, Math.max(placed.left + spot.half + 4, spot.x));
    }
    if (you.current) {
      you.current.hidden = placed.you === undefined;
      if (placed.you) you.current.style.transform = `translate(${placed.you.x.toFixed(1)}px, ${placed.you.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    spots.forEach((spot, party) => {
      const button = names.current[party];
      if (button) button.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px) translate(-50%, -50%)`;
    });
  }, []);

  useEffect(() => {
    if (!data || !canvas.current || stage.current) return;
    try {
      stage.current = new Stage(canvas.current, place, (seat) => setPerson(seat));
    } catch {
      // Without WebGL the card still asks, answers and lists.
    }
  }, [data, place]);

  const together = useMemo(() => {
    if (!data) return undefined;
    if (view.at === "you") return agreementWithYou(data.votes, answers);
    if (view.at === "party") return PARTIES.map((_, party) => agreementBetween(data.votes, view.party, party));
    return undefined;
  }, [data, view, answers]);

  useEffect(() => {
    const room = stage.current;
    if (!room || !data) return;
    room.seat(roster.map((index) => data.people[index]?.party ?? 0));
    if (together) {
      room.attendance(roster.map(() => true));
      room.you(view.at === "you");
      room.ballot([], "-");
      room.gather(
        together.map(({ same, of }) => (of > 0 ? same / of : undefined)),
        view.at === "party" ? view.party : undefined,
      );
    } else {
      room.sit();
      room.you(view.at === "question");
      room.attendance(roster.map((index) => !revealed || !sitting || sitting.roll[index] === "P"));
      room.ballot(revealed && vote ? ballotOf(data, vote, roster) : [], view.at === "question" ? (mine ?? "-") : "-");
    }
  }, [data, roster, together, view, revealed, sitting, vote, mine]);

  useEffect(() => {
    stage.current?.highlight(person, undefined);
  }, [person, data]);

  useLayoutEffect(() => {
    const measure = (): void => {
      const beside = innerWidth >= WIDE;
      stage.current?.frameWithin({
        top: (top.current?.offsetHeight ?? 0) + 6,
        bottom: beside ? 12 : (card.current?.offsetHeight ?? 0) + 18,
        left: beside ? (card.current?.offsetWidth ?? 0) + 24 : 0,
      });
    };
    measure();
    const watcher = new ResizeObserver(measure);
    if (card.current) watcher.observe(card.current);
    return () => watcher.disconnect();
  }, [data, view, person, revealed]);

  const go = (next: View): void => {
    setPerson(undefined);
    setView(next);
  };
  const open = (id: string): void => {
    setArchive(false);
    go({ at: "vote", id });
  };
  const start = (): void => {
    const index = QUESTIONS.findIndex(({ vote: id }) => answers[id] === undefined);
    go(index === -1 ? { at: "you" } : { at: "question", index });
  };
  const restart = (): void => {
    setAnswers({});
    go({ at: "question", index: 0 });
  };

  const holder = person === undefined ? undefined : roster[person];
  const content = (): ReactNode => {
    if (failed) return <p>{say("Os dados não carregaram. Atualiza a página.", "The data did not load. Reload the page.")}</p>;
    if (!data) return <p>{say("A abrir a sala…", "Opening the chamber…")}</p>;
    if (holder !== undefined) return <Deputy data={data} index={holder} say={say} language={language} open={open} close={() => setPerson(undefined)} />;
    if (view.at === "door") {
      const begun = QUESTIONS.some(({ vote: id }) => answers[id] !== undefined);
      const done = QUESTIONS.every(({ vote: id }) => answers[id] !== undefined);
      return (
        <>
          <h1>{say("És o deputado 231.", "You are the 231st member.")}</h1>
          <p>
            {say(
              "Vota 11 propostas que foram mesmo a votos no Parlamento. No fim, a sala junta-se à tua volta.",
              "Vote on 11 proposals that Portugal’s parliament really voted on. Then the room gathers round you.",
            )}
          </p>
          <p className="hint">{say("Ou toca num partido ou num deputado.", "Or tap a party or a member.")}</p>
          <div className="row">
            <button type="button" className="main" onClick={start}>
              {done ? say("Ver quem vota como eu", "See who votes like me") : begun ? say("Continuar", "Carry on") : say("Tomar o meu lugar", "Take my seat")}
            </button>
            <button type="button" onClick={() => setArchive(true)}>
              {say("Ver todas as votações", "See every vote")}
            </button>
          </div>
        </>
      );
    }
    if (together) {
      const centre = view.at === "party" ? view.party : undefined;
      return (
        <Closeness
          say={say}
          centre={centre}
          together={together}
          pick={(party) => go({ at: "party", party })}
          actions={
            view.at === "you" ? (
              <>
                <button type="button" className="main" onClick={() => setArchive(true)}>
                  {say("Ver todas as votações", "See every vote")}
                </button>
                <button type="button" onClick={restart}>
                  {say("Votar outra vez", "Vote again")}
                </button>
              </>
            ) : (
              <button type="button" className="main" onClick={() => go({ at: "door" })}>
                {say("Voltar à sala", "Back to the chamber")}
              </button>
            )
          }
        />
      );
    }
    if (!vote) return undefined;
    const question = view.at === "question" ? QUESTIONS[view.index] : undefined;
    if (question && !revealed) {
      return (
        <>
          <p className="small">{view.at === "question" && say(`${view.index + 1} de ${QUESTIONS.length}`, `${view.index + 1} of ${QUESTIONS.length}`)}</p>
          <h2>{question.ask[language]}</h2>
          <div className="paddles">
            {CHOICES.map((choice) => (
              <button key={choice} type="button" className={`paddle ${choice}`} onClick={() => setAnswers({ ...answers, [vote.id]: choice })}>
                <Icon choice={choice} />
                {choice === "F" ? say("A favor", "For") : choice === "C" ? say("Contra", "Against") : say("Abstenção", "Abstain")}
              </button>
            ))}
          </div>
        </>
      );
    }
    const next = view.at === "question" ? view.index + 1 : 0;
    return (
      <Outcome
        key={vote.id}
        data={data}
        vote={vote}
        sizes={sizes}
        roster={roster}
        ask={question?.ask[language]}
        mine={question ? mine : undefined}
        say={say}
        language={language}
        actions={
          question ? (
            <button type="button" className="main" onClick={() => go(next < QUESTIONS.length ? { at: "question", index: next } : { at: "you" })}>
              {next < QUESTIONS.length ? say("Próxima", "Next") : say("Ver quem vota como eu", "See who votes like me")}
            </button>
          ) : (
            <>
              <button type="button" className="main" onClick={() => setArchive(true)}>
                {say("Outra votação", "Another vote")}
              </button>
              <button type="button" onClick={() => go({ at: "door" })}>
                {say("Sair", "Leave")}
              </button>
            </>
          )
        }
      />
    );
  };

  return (
    <>
      <canvas ref={canvas} aria-hidden="true" />
      <div className={revealed ? "names voted" : "names"}>
        {data &&
          PARTIES.map((party, index) => {
            const position = revealed && vote ? positionOf(vote, index) : undefined;
            const share = together?.[index];
            const centre = view.at === "party" && view.party === index;
            return (
              <button
                key={party.id}
                type="button"
                ref={(button) => {
                  names.current[index] = button;
                }}
                className={(sizes[index] ?? 0) < 9 ? "few" : undefined}
                style={{ background: party.colour, color: inkOn(index) }}
                title={party.name}
                aria-label={say(`${party.name}: ver quem vota com este partido`, `${party.name}: see who votes with this party`)}
                onClick={() => go({ at: "party", party: index })}
              >
                {short(index)}
                {isChoice(position) && (
                  <i className={position}>
                    <Icon choice={position} />
                  </i>
                )}
                {share && !centre && share.of > 0 && <b>{Math.round((100 * share.same) / share.of)}%</b>}
              </button>
            );
          })}
        <span ref={you} hidden>
          {say("Tu", "You")}
        </span>
      </div>
      <header ref={top}>
        <button type="button" className="home" onClick={() => go({ at: "door" })}>
          {say("Parlamento", "Parliament")}
        </button>
        <button type="button" onClick={() => setArchive(true)} disabled={!data}>
          {say("Votações", "Votes")}
        </button>
        <button type="button" lang={other} onClick={() => (ORIGINS.has(location.origin) ? location.assign(ORIGIN[other]) : setLanguage(other))}>
          {other === "pt" ? "Português" : "English"}
        </button>
      </header>
      <main ref={card} aria-live="polite">
        {content()}
      </main>
      {archive && data && <Archive data={data} say={say} language={language} open={open} close={() => setArchive(false)} />}
    </>
  );
};

const Outcome = ({
  data,
  vote,
  sizes,
  roster,
  ask,
  mine,
  say,
  language,
  actions,
}: {
  data: Baked;
  vote: Vote;
  sizes: readonly number[];
  roster: readonly number[];
  ask: string | undefined;
  mine: Choice | undefined;
  say: Say;
  language: Language;
  actions: ReactNode;
}): ReactNode => {
  const initiative = data.initiatives[vote.initiative];
  const sitting = data.sittings[vote.sitting];
  const count = countOf(vote, sizes);
  const empty = roster.filter((index) => sitting?.roll[index] === "0");
  const apart = (vote.splits ?? []).map(([party, who, choice]) => {
    const name = "person" in who ? data.people[who.person]?.name : say(`${who.count} do ${short(party)}, sem nome no registo`, `${who.count} from ${short(party)}, not named`);
    const side = choice === "F" ? say("a favor", "for") : choice === "C" ? say("contra", "against") : say("absteve-se", "abstained");
    return `${name} (${"person" in who ? `${short(party)}, ` : ""}${side})`;
  });
  const official = initiative?.title ?? "";
  const title = ask ?? vote.description ?? official;
  return (
    <>
      <div className="verdict">
        <strong className={vote.result}>{resultIn(vote.result, language)}</strong>
        <span className="small">
          {say("Proposta: ", "Proposed by: ")}
          {initiative?.authors === "Governo" ? say("Governo", "the Government") : initiative?.authors}
          {" · "}
          {sitting && dateIn(sitting.date, language)}
        </span>
      </div>
      <h2 className={title.length > SPRAWLING ? "asked long last" : title.length > LONG ? "asked long" : "asked"}>{ask ?? <span lang="pt">{title}</span>}</h2>
      <ul className="sides">
        {CHOICES.map((choice) => (
          <li key={choice} className={mine === choice ? "mine" : undefined}>
            <span className={`count ${choice}`} title={choice === "F" ? say("A favor", "For") : choice === "C" ? say("Contra", "Against") : say("Abstenção", "Abstained")}>
              <Icon choice={choice} />
              {count[choice]}
            </span>
            <span className="who">
              <b>{choice === "F" ? say("A favor", "For") : choice === "C" ? say("Contra", "Against") : say("Abstenção", "Abstained")}</b>
              <span>
                {mine === choice && <i className="you">{say("Tu", "You")}</i>}
                {PARTIES.map((party, index) =>
                  positionOf(vote, index) === choice ? (
                    <i key={party.id} style={{ background: party.colour, color: inkOn(index) }}>
                      {short(index)}
                    </i>
                  ) : undefined,
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <details>
        <summary>{say("Mais sobre esta votação", "More about this vote")}</summary>
        <p className="small" lang="pt">
          {initiative?.type} n.º {initiative?.number}/XVII/{initiative?.session}.ª: {official}
        </p>
        <p className="small">
          {phaseIn(vote.phase, language)}.{" "}
          {say(
            "Os números são lugares: cada bancada conta por inteiro, menos quem votou à parte.",
            "The numbers are seats: each group counts in full, less anyone who voted apart.",
          )}
        </p>
        {apart.length > 0 && (
          <p className="small">
            {say("Votaram à parte: ", "Voted apart: ")}
            {apart.join("; ")}.
          </p>
        )}
        {empty.length > 0 && (
          <p className="small">
            {say(`Sem presença registada nesse dia (${empty.length}): `, `Not recorded present that day (${empty.length}): `)}
            {empty.map((index) => data.people[index]?.name).join(", ")}.
          </p>
        )}
      </details>
      <div className="row">{actions}</div>
    </>
  );
};

const Closeness = ({
  say,
  centre,
  together,
  pick,
  actions,
}: {
  say: Say;
  centre: number | undefined;
  together: readonly { same: number; of: number }[];
  pick: (party: number) => void;
  actions: ReactNode;
}): ReactNode => {
  const share = (party: number): number => {
    const { same, of } = together[party] ?? { same: 0, of: 0 };
    return of > 0 ? same / of : 0;
  };
  const order = PARTIES.map((_, party) => party)
    .filter((party) => party !== centre)
    .toSorted((a, b) => share(b) - share(a));
  return (
    <>
      <h2>{centre === undefined ? say("Quem vota como tu", "Who votes like you") : say(`Quem vota com: ${short(centre)}`, `Who votes with ${short(centre)}`)}</h2>
      <ol className="bars">
        {order.map((party) => (
          <li key={party}>
            <button type="button" onClick={() => pick(party)}>
              <span>{short(party)}</span>
              <span className="track">
                <i style={{ width: `${share(party) * 100}%`, background: PARTIES[party]?.colour }} />
              </span>
              <span>
                {centre === undefined
                  ? say(`${together[party]?.same} de ${together[party]?.of}`, `${together[party]?.same} of ${together[party]?.of}`)
                  : `${Math.round(share(party) * 100)}%`}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="small">
        {centre === undefined
          ? say(
              "Uma proposta de cada partido e uma do Governo. São só 11 votos, não um conselho de voto.",
              "One proposal from each party and one from the Government. Just 11 votes, not voting advice.",
            )
          : say("Votações em plenário desde junho de 2025, sem contar as unânimes.", "Plenary votes since June 2025, leaving out unanimous ones.")}
        {centre === undefined &&
          order.some((party) => (together[party]?.of ?? 0) < Math.max(...together.map(({ of }) => of))) &&
          say(" Só contam os votos que ficaram no registo.", " Only votes on the record count.")}
      </p>
      <div className="row">{actions}</div>
    </>
  );
};

const Deputy = ({
  data,
  index,
  say,
  language,
  open,
  close,
}: {
  data: Baked;
  index: number;
  say: Say;
  language: Language;
  open: (id: string) => void;
  close: () => void;
}): ReactNode => {
  const person = data.people[index];
  if (!person) return undefined;
  const days = data.sittings.filter((sitting) => sitting.roll[index] !== ".");
  const here = days.filter((sitting) => sitting.roll[index] === "P").length;
  const apart = data.votes.filter((vote) => vote.splits?.some(([party, who, choice]) => "person" in who && who.person === index && positionOf(vote, party) !== choice));
  return (
    <>
      <h2>{person.name}</h2>
      <p>
        {PARTIES[person.party]?.name}
        {" · "}
        {person.constituency}
        {person.independentSince &&
          say(`. Deputado não inscrito desde ${dateIn(person.independentSince, language)}`, `. Sits as an independent since ${dateIn(person.independentSince, language)}`)}
      </p>
      <div className="facts">
        <p>
          <strong>
            {here}
            <small>/{days.length}</small>
          </strong>
          {say("reuniões com presença registada", "sittings recorded present")}
        </p>
        <p>
          <strong>{apart.length}</strong>
          {say("votos diferentes da bancada", "votes apart from the group")}
        </p>
      </div>
      {apart.length > 0 && (
        <ul className="apart">
          {apart.toReversed().map((vote) => (
            <li key={vote.id}>
              <button type="button" lang="pt" onClick={() => open(vote.id)}>
                {vote.description ?? data.initiatives[vote.initiative]?.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button type="button" className="main" onClick={close}>
          {say("Fechar", "Close")}
        </button>
      </div>
    </>
  );
};
