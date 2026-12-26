import { expect, it } from "vite-plus/test";

import "./pixelWinter.css";
import { applyThemePalette } from "./themePalette";

it("applies holiday styling only to Winter Kittens and keeps the send arrow visible", () => {
  const root = document.documentElement;
  const winterZone = document.createElement("div");
  winterZone.dataset.winterZone = "true";
  const send = document.createElement("button");
  send.dataset.track = "composer.send";
  const arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  send.append(arrow);
  document.body.append(winterZone, send);
  using _elements = { [Symbol.dispose]: () => [winterZone, send].forEach((node) => node.remove()) };
  using _theme = { [Symbol.dispose]: () => applyThemePalette("system") };

  applyThemePalette("upcomputer", "dark");
  expect(getComputedStyle(winterZone).display).toBe("none");

  expect(() => applyThemePalette("winter-kittens", "dark")).not.toThrow();
  expect(root.dataset.themeId).toBe("winter-kittens");
  expect(getComputedStyle(winterZone).display).not.toBe("none");
  expect(getComputedStyle(arrow).display).not.toBe("none");
});
