import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { act, render } from "../../test/render";
import { Dialog, DialogPopup } from "../components/ui/dialog";
import { OpensidianNotesPanel } from "./OpensidianNotesPanel";
import type { OpensidianBridge, OpensidianReadResult, OpensidianSearchResult } from "./types";

it("keeps the newest search and preview when older local reads finish late", async () => {
  const initial = Promise.withResolvers<OpensidianSearchResult>();
  const first = Promise.withResolvers<OpensidianReadResult>();
  const second = Promise.withResolvers<OpensidianReadResult>();
  const bridge: OpensidianBridge = {
    searchOpensidian: vi.fn((query: string) =>
      query === ""
        ? initial.promise
        : Promise.resolve({
            status: "ok" as const,
            notes: [
              { path: "one.md", title: "First note", excerpt: "First result" },
              { path: "two.md", title: "Second note", excerpt: "Second result" },
            ],
            limited: false,
            skipped: 0,
          }),
    ),
    readOpensidianNote: vi.fn((relative: string) =>
      relative === "one.md" ? first.promise : second.promise,
    ),
    saveOpensidianNote: vi.fn(),
  };
  await using screen = await render(
    <Dialog open>
      <DialogPopup>
        <OpensidianNotesPanel bridge={bridge} />
      </DialogPopup>
    </Dialog>,
  );
  await vi.waitFor(() => expect(bridge.searchOpensidian).toHaveBeenCalledWith(""));
  await page.getByRole("searchbox", { name: "Search notes" }).fill("note");
  await expect.element(page.getByRole("button", { name: /First note/ })).toBeVisible();
  await act(() =>
    initial.resolve({
      status: "ok",
      notes: [{ path: "old.md", title: "Old result", excerpt: "Stale" }],
      limited: false,
      skipped: 0,
    }),
  );
  await expect.element(page.getByRole("button", { name: /Old result/ })).not.toBeInTheDocument();
  await page.getByRole("button", { name: /First note/ }).click();
  await vi.waitFor(() => expect(bridge.readOpensidianNote).toHaveBeenCalledWith("one.md"));
  await page.getByRole("button", { name: /Second note/ }).click();
  await act(() =>
    second.resolve({
      status: "ok",
      note: { path: "two.md", title: "Second note", text: "Current preview [[Project]]" },
    }),
  );
  await expect
    .element(page.getByText("Current preview [[Project]]", { exact: true }))
    .toBeVisible();
  await page.getByRole("button", { name: /Second note/ }).click();
  await expect
    .element(page.getByText("Current preview [[Project]]", { exact: true }))
    .toBeVisible();
  await act(() =>
    first.resolve({
      status: "ok",
      note: { path: "one.md", title: "First note", text: "Stale preview" },
    }),
  );
  await expect.element(page.getByText("Stale preview", { exact: true })).not.toBeInTheDocument();
  await expect
    .element(page.getByText("Current preview [[Project]]", { exact: true }))
    .toBeVisible();
  await expect.element(page.getByRole("button", { name: "Attach to draft" })).toBeDisabled();
  await screen.unmount();
});
