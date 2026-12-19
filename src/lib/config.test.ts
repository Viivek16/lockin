import { describe, it, expect } from "vitest";
import { passwordMatches } from "./config";

describe("passwordMatches", () => {
  it("matches when the stored hash equals the input hash", () => {
    expect(passwordMatches("abc123", "abc123")).toBe(true);
  });
  it("rejects a wrong hash", () => {
    expect(passwordMatches("abc123", "def456")).toBe(false);
  });
  it("fails open when no password is set (never trap the user)", () => {
    // Switching to the password wall without setting one must not lock you out forever.
    expect(passwordMatches("anything", null)).toBe(true);
    expect(passwordMatches("anything", "")).toBe(true);
  });
});
