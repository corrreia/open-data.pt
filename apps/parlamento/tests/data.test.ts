import { describe, expect, it } from "vitest";
import { type Baked, type Vote, agreementBetween, agreementWithYou, ballotOf, baseRoster, countOf, rosterOf } from "../src/data.ts";

const PS = 5;
const PSD = 6;
const vote = (over: Partial<Vote>): Vote => ({
  id: "1",
  sitting: 0,
  phase: "Votação na generalidade",
  result: "Aprovado",
  initiative: 0,
  positions: "FFFFFFCACF",
  ...over,
});
const data: Baked = {
  people: [
    { name: "Ana", party: PS, constituency: "Lisboa" },
    { name: "Bento", party: PS, constituency: "Porto" },
    { name: "Carla", party: PSD, constituency: "Braga" },
  ],
  sittings: [
    { date: "2025-06-03", roll: "P.P" },
    { date: "2026-12-18", roll: ".PP" },
  ],
  initiatives: [],
  votes: [],
};
const seats = [1, 3, 6, 1, 1, 58, 89, 9, 2, 60];

describe("votes", () => {
  it("counts a group by all its seats", () => {
    expect(countOf(vote({}), seats)).toEqual({ F: 130, C: 91, A: 9 });
  });
  it("moves whoever voted apart, named or only counted", () => {
    const split = vote({
      splits: [
        [PSD, { person: 2 }, "F"],
        [PS, { count: 3 }, "A"],
      ],
    });
    expect(countOf(split, seats)).toEqual({ F: 128, C: 90, A: 12 });
  });
  it("takes a unanimous vote as everybody in favour", () => {
    expect(countOf(vote({ positions: "" }), seats)).toEqual({ F: 230, C: 0, A: 0 });
  });
  it("gives a named member their own paddle", () => {
    expect(ballotOf(data, vote({ splits: [[PS, { person: 1 }, "A"]] }), [0, 1, 2])).toEqual(["F", "A", "C"]);
  });
});

describe("the seats", () => {
  it("hands a seat to whoever held it that day", () => {
    const base = baseRoster(data);
    expect(base).toEqual([1, 2]);
    expect(rosterOf(data, base, { date: "2025-06-03", roll: "P.P" })).toEqual([0, 2]);
  });
});

describe("agreement", () => {
  it("skips unanimous votes and groups with no position", () => {
    const votes = [vote({}), vote({ positions: "" }), vote({ positions: "-FFFFFFFFF" })];
    expect(agreementBetween(votes, PS, PSD)).toEqual({ same: 1, of: 2 });
    expect(agreementBetween(votes, 0, PS)).toEqual({ same: 1, of: 1 });
  });
  it("compares each group with your answers only", () => {
    const with_ = agreementWithYou([vote({}), vote({ id: "2" })], { "1": "C" });
    expect(with_[PSD]).toEqual({ same: 1, of: 1 });
    expect(with_[PS]).toEqual({ same: 0, of: 1 });
  });
});
