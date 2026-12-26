import * as Schema from "effect/Schema";

export const OPENSIDIAN_MAX_NOTE_BYTES = 256 * 1024;
export const OPENSIDIAN_MAX_QUERY_LENGTH = 120;
export const OPENSIDIAN_CHANNELS = {
  search: "desktop:search-opensidian",
  read: "desktop:read-opensidian-note",
  save: "desktop:save-opensidian-note",
} as const;

export const OpensidianQuery = Schema.String.check(Schema.isMaxLength(OPENSIDIAN_MAX_QUERY_LENGTH));
export const OpensidianNotePath = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(1024),
);
export const OpensidianSaveInput = Schema.Struct({
  title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200)),
  text: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(OPENSIDIAN_MAX_NOTE_BYTES)),
});
export type OpensidianSaveInput = typeof OpensidianSaveInput.Type;

export const OpensidianFailure = Schema.Struct({
  status: Schema.Literal("error"),
  reason: Schema.Literals([
    "unavailable",
    "missing-vault",
    "invalid-path",
    "unsafe-path",
    "not-found",
    "too-large",
    "invalid-input",
    "io-error",
    "name-conflict",
  ]),
});
export type OpensidianFailure = typeof OpensidianFailure.Type;

export const OpensidianNoteSummary = Schema.Struct({
  path: Schema.String,
  title: Schema.String,
  excerpt: Schema.String,
});
export type OpensidianNoteSummary = typeof OpensidianNoteSummary.Type;

export const OpensidianSearchResult = Schema.Union([
  Schema.Struct({
    status: Schema.Literal("ok"),
    notes: Schema.Array(OpensidianNoteSummary),
    limited: Schema.Boolean,
    skipped: Schema.Number,
  }),
  OpensidianFailure,
]);
export type OpensidianSearchResult = typeof OpensidianSearchResult.Type;

export const OpensidianReadResult = Schema.Union([
  Schema.Struct({
    status: Schema.Literal("ok"),
    note: Schema.Struct({ path: Schema.String, title: Schema.String, text: Schema.String }),
  }),
  OpensidianFailure,
]);
export type OpensidianReadResult = typeof OpensidianReadResult.Type;

export const OpensidianSaveResult = Schema.Union([
  Schema.Struct({ status: Schema.Literal("ok"), path: Schema.String, title: Schema.String }),
  OpensidianFailure,
]);
export type OpensidianSaveResult = typeof OpensidianSaveResult.Type;
