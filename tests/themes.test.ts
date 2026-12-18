import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { nextTheme, THEMES } from "../src/themes.ts";

const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

function colours(theme: string): Record<string, string> {
  const block = css.split(`[data-theme="${theme}"] {`)[1]!.split("}")[0]!;
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
}

/** WCAG contrast between two colours, from 1 to 21. */
function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

describe.each(THEMES)("colours: %s", (theme) => {
  const c = colours(theme);

  test("defines every colour", () => {
    expect(Object.keys(c).sort()).toEqual(Object.keys(colours("night")).sort());
  });

  test.each([
    ["ink", "table"], ["ink", "panel"], ["soft", "table"], ["soft", "panel"], ["ink", "line"],
    ["on-card", "card"], ["good", "panel"], ["hot", "table"], ["card", "panel"],
  ])("%s is readable on %s", (text, background) => {
    expect(contrast(c[text]!, c[background]!)).toBeGreaterThanOrEqual(4.5);
  });
});

test("the button goes through every palette and back", () => {
  let theme = THEMES[0] as (typeof THEMES)[number];
  const seen = THEMES.map(() => (theme = nextTheme(theme)));
  expect(new Set(seen).size).toBe(THEMES.length);
  expect(theme).toBe(THEMES[0]);
});
