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
export interface OpensidianNoteSummary {
  readonly path: string;
  readonly title: string;
  readonly excerpt: string;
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
  | {
      readonly status: "ok";
      readonly note: { readonly path: string; readonly title: string; readonly text: string };
    }
  | OpensidianFailure;
export type OpensidianSaveResult =
  | { readonly status: "ok"; readonly path: string; readonly title: string }
  | OpensidianFailure;
