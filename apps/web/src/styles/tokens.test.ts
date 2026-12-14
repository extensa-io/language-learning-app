import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Vitest stubs CSS imports (including ?raw), so read the stylesheet from disk.
const css = readFileSync(join(import.meta.dirname, "tokens.css"), "utf8");

type Rgb = readonly [number, number, number];

function block(selector: string): Map<string, string> {
  const escaped = selector.replace(".", "\\.");
  const match = new RegExp(`(?:^|\\n)${escaped} \\{([\\s\\S]*?)\\n\\}`).exec(
    css,
  );
  const body = match?.[1];
  if (body === undefined) throw new Error(`missing ${selector} block`);
  const vars = new Map<string, string>();
  for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    if (name !== undefined && value !== undefined) vars.set(name, value.trim());
  }
  return vars;
}

const light = block(":root");
const dark = new Map([...light, ...block(".dark")]);

function hex(value: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(value);
  const digits = m?.[1];
  if (digits === undefined) throw new Error(`not a hex color: ${value}`);
  return [0, 2, 4].map((i) =>
    Number.parseInt(digits.slice(i, i + 2), 16),
  ) as unknown as Rgb;
}

function resolve(vars: Map<string, string>, name: string): Rgb {
  const value = vars.get(name);
  if (value === undefined) throw new Error(`missing ${name}`);
  const ref = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  if (ref !== undefined) return resolve(vars, ref);
  const mix =
    /^color-mix\(in srgb, (var\(--[\w-]+\)|#[0-9a-f]{6}) (\d+)%, transparent\)$/i.exec(
      value,
    );
  if (mix?.[1] !== undefined && mix[2] !== undefined) {
    // Translucent fill composited over the page background.
    const inner = /^var\((--[\w-]+)\)$/.exec(mix[1])?.[1];
    const top = inner === undefined ? hex(mix[1]) : resolve(vars, inner);
    const base = resolve(vars, "--background");
    const a = Number.parseInt(mix[2], 10) / 100;
    return top.map(
      (c, i) => c * a + (base[i] ?? 0) * (1 - a),
    ) as unknown as Rgb;
  }
  return hex(value);
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/** [text token, background token]; all are normal-size text, so AA is 4.5:1. */
const textPairs = [
  ["--foreground", "--background"],
  ["--muted-foreground", "--background"],
  ["--muted-foreground", "--muted"],
  ["--card-foreground", "--card"],
  ["--popover-foreground", "--popover"],
  ["--primary-foreground", "--primary"],
  ["--primary-text", "--background"],
  ["--secondary-foreground", "--secondary"],
  ["--accent-foreground", "--accent"],
  ["--highlight-foreground", "--highlight"],
  ["--danger-foreground", "--danger"],
  ["--success-foreground", "--success"],
  ["--warning-foreground", "--warning"],
  ["--info-foreground", "--info"],
  ["--foreground", "--word-unknown-bg"],
] as const;

/** Non-text indicators (focus ring, word-status underlines) need 3:1 against the page. */
const nonTextPairs = [
  ["--ring", "--background"],
  ["--word-unknown", "--background"],
  ["--word-learning", "--background"],
  ["--input", "--background"],
] as const;

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme contrast", (_theme, vars) => {
  it.each(textPairs)("%s on %s meets WCAG AA (4.5:1)", (fg, bg) => {
    expect(
      contrast(resolve(vars, fg), resolve(vars, bg)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it.each(nonTextPairs)("%s on %s meets the 3:1 non-text minimum", (fg, bg) => {
    expect(
      contrast(resolve(vars, fg), resolve(vars, bg)),
    ).toBeGreaterThanOrEqual(3);
  });
});
