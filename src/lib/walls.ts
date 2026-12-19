// Lock-wall challenge generators + answer checking.
// A wall presents something the user must actively answer/solve — never
// "type this sentence" (voice-to-text defeats it).

export type Difficulty = "easy" | "medium" | "hard";
export interface Challenge {
  prompt: string;
  answer: string;
}
export interface MathChallenge {
  prompt: string;
  answer: number;
}

const randInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;
const pick = <T>(arr: readonly T[]): T => arr[randInt(0, arr.length - 1)];

/** Generate an arithmetic problem. prompt is strictly `"A <op> B"`. */
export function genMath(difficulty: Difficulty): MathChallenge {
  const ops =
    difficulty === "easy" ? (["+", "-"] as const) : (["+", "-", "×"] as const);
  const op = pick(ops);
  let a: number, b: number;
  if (op === "×") {
    const hi = difficulty === "hard" ? 20 : difficulty === "medium" ? 12 : 9;
    a = randInt(2, hi);
    b = randInt(2, hi);
  } else {
    const [lo, hi] =
      difficulty === "hard" ? [20, 99] : difficulty === "medium" ? [10, 49] : [1, 9];
    a = randInt(lo, hi);
    b = randInt(lo, hi);
  }
  const answer = op === "+" ? a + b : op === "-" ? a - b : a * b;
  return { prompt: `${a} ${op} ${b}`, answer };
}

export const RIDDLES: readonly Challenge[] = [
  { prompt: "The more you take, the more you leave behind. What am I?", answer: "footsteps" },
  { prompt: "What has keys but can't open locks?", answer: "piano" },
  { prompt: "What has to be broken before you can use it?", answer: "egg" },
  { prompt: "What gets wetter the more it dries?", answer: "towel" },
  { prompt: "What has a head and a tail but no body?", answer: "coin" },
  { prompt: "What can travel around the world while staying in a corner?", answer: "stamp" },
  { prompt: "What has many teeth but cannot bite?", answer: "comb" },
  { prompt: "What goes up but never comes down?", answer: "age" },
];

export const TRIVIA: readonly Challenge[] = [
  { prompt: "What is the capital of France?", answer: "paris" },
  { prompt: "How many continents are there on Earth?", answer: "7" },
  { prompt: "What planet is known as the Red Planet?", answer: "mars" },
  { prompt: "What is the chemical symbol for gold?", answer: "au" },
  { prompt: "How many sides does a hexagon have?", answer: "6" },
  { prompt: "What is the largest ocean on Earth?", answer: "pacific" },
  { prompt: "In what language is this app's backend written?", answer: "rust" },
  { prompt: "What year did the first human walk on the Moon?", answer: "1969" },
];

export const pickRiddle = (): Challenge => pick(RIDDLES);
export const pickTrivia = (): Challenge => pick(TRIVIA);

/** Loose answer match: trim + case-insensitive for text, by-value for numbers. */
export function checkAnswer(given: string, expected: string | number): boolean {
  const g = given.trim();
  if (typeof expected === "number") {
    if (g === "") return false;
    return Number(g) === expected;
  }
  return g.toLowerCase() === String(expected).trim().toLowerCase();
}
