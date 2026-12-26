import winterKittensSource from "./winter-kittens.json" with { type: "json" };

import type { ThemeColors, ThemeDefinition, ThemeVariants } from "./themePalettes.ts";

export const WINTER_KITTENS_THEME_ID = "winter-kittens";

const stripSection = (css: string, start: string, end: string) => {
  const startIndex = css.indexOf(start);
  const endIndex = css.indexOf(end, startIndex);
  return startIndex === -1 || endIndex === -1
    ? css
    : `${css.slice(0, startIndex)}${css.slice(endIndex)}`;
};

function shippedWinterCss(css: string): string {
  let scoped = css;
  scoped = stripSection(scoped, "[data-sidebar-chrome-header]", "/* Terminal drawer");
  scoped = stripSection(scoped, "/* ===== Sidebar:", "/* ===== New Year snowfall ===== */");
  scoped = stripSection(
    scoped,
    "/* ===== Warm garland hanging on the sidebar logo ===== */",
    "/* ===== Snowman sticker inside the composer panel ===== */",
  );
  scoped = stripSection(
    scoped,
    "/* Santa hat on the wordmark, based on T3 Christmas */",
    "/* Original T3 Christmas sleigh, occasional flyby */",
  );
  scoped = scoped.slice(0, scoped.indexOf("/* Recolor the existing icon treatment and globe"));
  scoped = scoped.replaceAll("html::", ":scope::").replaceAll(":root", ":scope");
  return `@scope (html[data-theme-id="${WINTER_KITTENS_THEME_ID}"]) {\n${scoped.trim()}\n}`;
}

/** Web/desktop-only shipped theme. The original imported file is kept verbatim beside this module. */
export const WINTER_KITTENS_THEME: ThemeDefinition = {
  id: WINTER_KITTENS_THEME_ID,
  label: winterKittensSource.name,
  appearance: winterKittensSource.appearance as ThemeDefinition["appearance"],
  colors: winterKittensSource.colors as ThemeColors,
  variants: winterKittensSource.variants as ThemeVariants,
  css: shippedWinterCss(winterKittensSource.css),
};
