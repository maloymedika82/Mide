import { describe, expect, it, vi } from "vite-plus/test";

import { attachOpensidianNote, registerOpensidianComposer } from "./composerAttachment";
import type { OpensidianNote } from "./types";

const note: OpensidianNote = {
  path: "folder/context.md",
  title: "Context",
  text: "# Context\n[[Project]]\nOnly the chosen note.",
};

describe("Opensidian composer attachment", () => {
  it("adds a Markdown file to the registered draft through the established intake", async () => {
    const attach = vi.fn(async (_files: File[]) => true);
    const target = { targetKey: "local/chat-a", attach };
    const unregister = registerOpensidianComposer(target);
    try {
      expect(await attachOpensidianNote(target, async () => note)).toBe(true);
      const file = attach.mock.calls[0]?.[0][0];
      expect(file?.name).toBe("context.md");
      expect(file?.type).toBe("text/markdown");
      expect(await file?.text()).toBe(note.text);
    } finally {
      unregister();
    }
  });

  it("drops a delayed note read after navigation, including returning to the same thread", async () => {
    let resolve: (value: OpensidianNote) => void = () => {};
    const load = new Promise<OpensidianNote>((done) => {
      resolve = done;
    });
    const attachA = vi.fn(async () => true);
    const oldTarget = { targetKey: "local/chat-a", attach: attachA };
    const unregisterA = registerOpensidianComposer(oldTarget);
    const pending = attachOpensidianNote(oldTarget, () => load);
    unregisterA();
    const attachB = vi.fn(async () => true);
    const unregisterB = registerOpensidianComposer({ targetKey: "local/chat-b", attach: attachB });
    const unregisterReturn = registerOpensidianComposer({
      targetKey: "local/chat-a",
      attach: attachA,
    });
    try {
      unregisterB();
      resolve(note);
      expect(await pending).toBe(false);
      expect(attachA).not.toHaveBeenCalled();
      expect(attachB).not.toHaveBeenCalled();
    } finally {
      unregisterReturn();
    }
  });
});
