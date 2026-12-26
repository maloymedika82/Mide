export interface OpensidianNoteSummary {
  readonly path: string;
  readonly title: string;
  readonly excerpt: string;
}

export interface OpensidianNote {
  readonly path: string;
  readonly title: string;
  readonly text: string;
}

export interface OpensidianFailure {
  readonly status: "error";
  readonly reason:
    | "unavailable"
    | "missing-vault"
    | "invalid-path"
    | "unsafe-path"
    | "not-found"
    | "too-large"
    | "invalid-input"
    | "io-error"
    | "name-conflict";
}

export type OpensidianSearchResult =
  | {
      readonly status: "ok";
      readonly notes: ReadonlyArray<OpensidianNoteSummary>;
      readonly limited: boolean;
      readonly skipped: number;
    }
  | OpensidianFailure;

export type OpensidianReadResult =
  | { readonly status: "ok"; readonly note: OpensidianNote }
  | OpensidianFailure;
export type OpensidianSaveResult =
  | { readonly status: "ok"; readonly path: string; readonly title: string }
  | OpensidianFailure;

export interface OpensidianBridge {
  readonly searchOpensidian: (query: string) => Promise<OpensidianSearchResult>;
  readonly readOpensidianNote: (relative: string) => Promise<OpensidianReadResult>;
  readonly saveOpensidianNote: (input: {
    readonly title: string;
    readonly text: string;
  }) => Promise<OpensidianSaveResult>;
  readonly openOpensidian?: () => Promise<boolean>;
}

export function getOpensidianBridge(): OpensidianBridge | null {
  const bridge: Partial<OpensidianBridge> | undefined = window.desktopBridge;
  return bridge?.searchOpensidian && bridge.readOpensidianNote && bridge.saveOpensidianNote
    ? (bridge as OpensidianBridge)
    : null;
}
