import { describe, it, expect } from "vitest";
import { genMath, pickRiddle, pickTrivia, checkAnswer, RIDDLES, TRIVIA } from "./walls";

describe("genMath", () => {
  it("produces an arithmetically correct, solvable problem", () => {
    for (const diff of ["easy", "medium", "hard"] as const) {
      for (let i = 0; i < 100; i++) {
        const { prompt, answer } = genMath(diff);
        expect(Number.isInteger(answer)).toBe(true);
        // prompt format is strictly "A <op> B"; recompute and compare.
        const m = prompt.match(/^(-?\d+)\s*([+\-×])\s*(-?\d+)$/);
        expect(m, `prompt "${prompt}" not in "A op B" form`).not.toBeNull();
        const [, a, op, b] = m!;
        const x = Number(a), y = Number(b);
        const computed = op === "+" ? x + y : op === "-" ? x - y : x * y;
        expect(computed).toBe(answer);
      }
    }
  });
});

describe("checkAnswer", () => {
  it("matches text loosely (trim + case-insensitive)", () => {
    expect(checkAnswer("  Paris ", "paris")).toBe(true);
    expect(checkAnswer("PARIS", "Paris")).toBe(true);
  });
  it("rejects a wrong answer", () => {
    expect(checkAnswer("London", "Paris")).toBe(false);
    expect(checkAnswer("", "Paris")).toBe(false);
  });
  it("compares numbers by value, ignoring whitespace", () => {
    expect(checkAnswer(" 42 ", 42)).toBe(true);
    expect(checkAnswer("41", 42)).toBe(false);
  });
});

describe("pickRiddle / pickTrivia", () => {
  it("returns a non-empty item drawn from the bundled bank", () => {
    const r = pickRiddle();
    expect(r.prompt.length).toBeGreaterThan(0);
    expect(r.answer.length).toBeGreaterThan(0);
    expect(RIDDLES).toContainEqual(r);

    const t = pickTrivia();
    expect(t.prompt.length).toBeGreaterThan(0);
    expect(t.answer.length).toBeGreaterThan(0);
    expect(TRIVIA).toContainEqual(t);
  });
});
