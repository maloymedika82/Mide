import { useLayoutEffect } from "react";

import { useStableCallback } from "../hooks/useStableCallback";
import { registerOpensidianComposer } from "./composerAttachment";

export function useOpensidianComposerAttachment({
  targetKey,
  enabled,
  addComposerAttachments,
}: {
  readonly targetKey: string;
  /** Enable only for an editable composer connected to this desktop's local environment. */
  readonly enabled: boolean;
  readonly addComposerAttachments: (files: File[]) => Promise<boolean>;
}) {
  const attach = useStableCallback((files: File[]) => addComposerAttachments(files));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- binds the visible local composer to note attachment requests and invalidates its identity before navigation paints
  useLayoutEffect(() => {
    if (!enabled) return;
    return registerOpensidianComposer({ targetKey, attach });
  }, [targetKey, enabled, attach]);
}
