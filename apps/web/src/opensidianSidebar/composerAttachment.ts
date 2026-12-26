import type { OpensidianNote } from "./types";

export interface OpensidianComposerTarget {
  readonly targetKey: string;
  readonly attach: (files: File[]) => Promise<boolean>;
}

let current: OpensidianComposerTarget | null = null;
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

export function registerOpensidianComposer(target: OpensidianComposerTarget) {
  current = target;
  changed();
  return () => {
    if (current !== target) return;
    current = null;
    changed();
  };
}

export const getOpensidianComposerTarget = () => current;
export const getServerOpensidianComposerTarget = () => null;
export function subscribeOpensidianComposer(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function attachOpensidianNote(
  target: OpensidianComposerTarget,
  load: () => Promise<OpensidianNote | null>,
): Promise<boolean> {
  if (current !== target) return false;
  const note = await load();
  // A target is one committed composer registration, not just a reusable thread id.
  if (!note || current !== target) return false;
  const filename = note.path.split(/[\\/]/).at(-1) || "note.md";
  return target.attach([new File([note.text], filename, { type: "text/markdown" })]);
}
