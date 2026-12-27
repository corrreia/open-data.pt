import { say } from "../language.ts";
import { useCallback, useEffect, useState } from "react";

/** What a read from open-data.pt is doing: still out, back, or failed. */
export type Read<Data> = { state: "loading" } | { state: "ready"; data: Data } | { state: "failed"; message: string; retry: () => void };

/** open-data.pt keeps an answer at its edge for up to five minutes; asking sooner would bring the same one. */
const FRESH_MS = 5 * 60_000;

interface Kept<Data> {
  at: number;
  answer: Promise<Data>;
}

/** Remembers a read for as long as its answer would not change, so that every page that needs it shares one request. */
export function shared<Data>(read: () => Promise<Data>): () => Promise<Data> {
  const kept = sharedBy<Data>(read);
  return () => kept("");
}

/** The same, for a read that depends on what is asked for. A failure is not remembered. */
export function sharedBy<Data>(read: (key: string) => Promise<Data>): (key: string) => Promise<Data> {
  const answers = new Map<string, Kept<Data>>();
  return (key) => {
    const kept = answers.get(key);
    if (kept !== undefined && Date.now() - kept.at < FRESH_MS) return kept.answer;
    const answer = read(key);
    answers.set(key, { at: Date.now(), answer });
    answer.catch(() => answers.delete(key));
    return answer;
  };
}

/** Reads when shown, when what is asked for changes, and again when the reader comes back to a page left open. */
export function useRead<Data>(key: string, read: () => Promise<Data>): Read<Data> {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; read: Read<Data> }>({ key, read: { state: "loading" } });
  const retry = useCallback(() => {
    setResult({ key, read: { state: "loading" } });
    setAttempt((count) => count + 1);
  }, [key]);

  useEffect(() => {
    let current = true;
    const ask = (again: boolean): void => {
      read().then(
        (data) => current && setResult({ key, read: { state: "ready", data } }),
        // Coming back to a page with no network leaves what it already showed. A fetch that never got through fails as a TypeError.
        (error: Error) =>
          current &&
          !again &&
          setResult({
            key,
            read: { state: "failed", message: error instanceof TypeError ? say("Verifique a ligação à internet", "Check your internet connection") : error.message, retry },
          }),
      );
    };
    const back = (): void => {
      if (document.visibilityState === "visible") ask(true);
    };
    ask(false);
    document.addEventListener("visibilitychange", back);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", back);
    };
    // The key says what the read asks for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  return result.key === key ? result.read : { state: "loading" };
}
