import { describe, expect, it } from "@effect/vitest";
import {
  RESERVED_THEME_IDS,
  WINTER_KITTENS_THEME,
  WINTER_KITTENS_THEME_ID,
} from "@t3tools/shared/themePalettes";

import { getThemeDefinition, getThemeModes } from "./themePalette";

describe("Winter Kittens shipped theme", () => {
  it("resolves as a reserved built-in card with both appearances", () => {
    expect(getThemeDefinition(WINTER_KITTENS_THEME_ID)).toBe(WINTER_KITTENS_THEME);
    expect(RESERVED_THEME_IDS.has(WINTER_KITTENS_THEME_ID)).toBe(true);
    expect(getThemeModes(WINTER_KITTENS_THEME)).toEqual(["light", "dark"]);
    expect(WINTER_KITTENS_THEME.label).toBe("Winter Kittens");
    expect(WINTER_KITTENS_THEME.colors.canvas).toBe("#152133");
  });

  it("scopes holiday art without capturing global product behavior", () => {
    const css = WINTER_KITTENS_THEME.css ?? "";
    expect(css).toMatch(/^@scope \(html\[data-theme-id="winter-kittens"\]\)/);
    expect(css).toContain("New Year snowfall");
    expect(css).toContain("maloy-original-sleigh-pass");
    expect(css).not.toMatch(/bots\.create|data-computer-bots|sidebar-working-header/);
    expect(css).not.toMatch(/clean red globe|bg-\(--composer-send|sidebar-chrome-header/);
  });
});
