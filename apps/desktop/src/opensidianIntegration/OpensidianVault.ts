import * as ByteSize from "effect/ByteSize";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import {
  OPENSIDIAN_MAX_NOTE_BYTES,
  OpensidianNotePath,
  OpensidianQuery,
  OpensidianSaveInput,
  type OpensidianFailure,
  type OpensidianReadResult,
  type OpensidianSaveResult,
  type OpensidianSearchResult,
} from "./schemas.ts";

const MAX_ENTRIES = 10_000;
const MAX_NOTES = 500;
const MAX_RESULTS = 30;
const MAX_DEPTH = 12;
const MAX_SEARCH_BYTES = 8 * 1024 * 1024;
const isNotePath = Schema.is(OpensidianNotePath);
const isQuery = Schema.is(OpensidianQuery);
const isSaveInput = Schema.is(OpensidianSaveInput);
const sameInode = Option.makeEquivalence<bigint>((a, b) => a === b);

const failure = (reason: OpensidianFailure["reason"]): OpensidianFailure => ({
  status: "error",
  reason,
});

export function noteBody(text: string): string {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return normalized;
  const end = /^\s*(?:---|\.\.\.)\s*$/m.exec(normalized.slice(4));
  // An unfinished frontmatter block must not leak metadata into search or attachments.
  return end ? normalized.slice(4 + end.index + end[0].length).replace(/^\n/, "") : "";
}

function plainText(text: string) {
  return text
    .replace(
      /!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
      (_match, target: string, alias?: string) => alias ?? target,
    )
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/[`*_#>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function notePresentation(relative: string, text: string, query = "") {
  const body = noteBody(text);
  const heading = /^#\s+(.+?)\s*#*\s*$/m.exec(body)?.[1];
  const title =
    (heading ? plainText(heading) : relative.split("/").at(-1)?.replace(/\.md$/i, "")) || "Note";
  const visible = plainText(body);
  const position = query ? visible.toLocaleLowerCase().indexOf(query.toLocaleLowerCase()) : -1;
  const start = Math.max(0, position - 48);
  return {
    title: title.slice(0, 200),
    excerpt: `${start ? "…" : ""}${visible.slice(start, start + 200)}`,
  };
}

export function noteFilename(title: string) {
  const safe = title
    .normalize("NFC")
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "")
    .replace(/\.md$/i, "")
    .slice(0, 100)
    .replace(/[. ]+$/g, "");
  return !safe || /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(safe)
    ? `Note${safe ? ` ${safe}` : ""}`
    : safe;
}

export const makeOpensidianVault = Effect.fn("desktop.opensidian.makeVault")(function* (
  configuredRoot: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  // Windows has no O_NOFOLLOW. Check every component and compare the opened file's identity instead.
  const noFollow = (yield* HostProcess.Platform) !== "win32";

  const root = Effect.fn("desktop.opensidian.root")(function* () {
    const info = yield* fs
      .lstat(configuredRoot)
      .pipe(
        Effect.mapError((error) =>
          failure(error.reason._tag === "NotFound" ? "missing-vault" : "io-error"),
        ),
      );
    if (info.type !== "Directory") return yield* Effect.fail(failure("unsafe-path"));
    const canonical = yield* fs.realPath(configuredRoot);
    return { canonical, info };
  });

  const assertRoot = Effect.fn("desktop.opensidian.assertRoot")(function* (base: {
    canonical: string;
    info: FileSystem.File.Info;
  }) {
    const current = yield* root();
    if (
      path.relative(current.canonical, base.canonical) !== "" ||
      current.info.dev !== base.info.dev ||
      !sameInode(current.info.ino, base.info.ino)
    ) {
      return yield* Effect.fail(failure("unsafe-path"));
    }
  });

  const resolveNote = Effect.fn("desktop.opensidian.resolveNote")(function* (
    base: { canonical: string; info: FileSystem.File.Info },
    relative: string,
  ) {
    const parts = relative.split(/[\\/]/);
    if (
      !isNotePath(relative) ||
      path.isAbsolute(relative) ||
      parts.some(
        (part) =>
          !part || part.startsWith(".") || /[\x00-\x1f<>:"|?*]/.test(part) || /[. ]$/.test(part),
      ) ||
      !/\.md$/i.test(relative)
    )
      return yield* Effect.fail(failure("invalid-path"));
    yield* assertRoot(base);
    let target = base.canonical;
    let info = base.info;
    for (const [index, part] of parts.entries()) {
      target = path.join(target, part);
      info = yield* fs.lstat(target);
      if (
        info.type !== (index === parts.length - 1 ? "File" : "Directory") ||
        path.relative(yield* fs.realPath(target), target) !== ""
      )
        return yield* Effect.fail(failure("unsafe-path"));
    }
    return { target, info, relative: parts.join("/") };
  });

  const readNote = Effect.fn("desktop.opensidian.readNote")(function* (
    base: { canonical: string; info: FileSystem.File.Info },
    relative: string,
  ) {
    const resolved = yield* resolveNote(base, relative);
    if (ByteSize.toBigInt(resolved.info.size) > BigInt(OPENSIDIAN_MAX_NOTE_BYTES))
      return yield* Effect.fail(failure("too-large"));
    const file = yield* fs.open(resolved.target, { flag: "r", noFollow });
    const info = yield* file.stat;
    if (
      info.type !== "File" ||
      info.dev !== resolved.info.dev ||
      !sameInode(info.ino, resolved.info.ino)
    )
      return yield* Effect.fail(failure("unsafe-path"));
    yield* resolveNote(base, relative);
    const bytes = new Uint8Array(OPENSIDIAN_MAX_NOTE_BYTES + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = yield* file.read(bytes.subarray(length));
      if (count === 0) break;
      length += count;
    }
    if (length > OPENSIDIAN_MAX_NOTE_BYTES) return yield* Effect.fail(failure("too-large"));
    const text = yield* Effect.try({
      try: () => new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length)),
      catch: () => failure("invalid-input"),
    });
    if (text.includes("\0")) return yield* Effect.fail(failure("invalid-input"));
    return { relative: resolved.relative, text, info, length };
  });

  const publicFailure = (
    error: OpensidianFailure | { readonly reason: { readonly _tag: string } },
  ): OpensidianFailure =>
    "status" in error
      ? error
      : failure(error.reason._tag === "NotFound" ? "not-found" : "io-error");

  const read = Effect.fn("desktop.opensidian.read")(function* (
    relative: string,
  ): Effect.fn.Return<OpensidianReadResult, never, never> {
    return yield* Effect.gen(function* () {
      const base = yield* root();
      const note = yield* readNote(base, relative);
      return {
        status: "ok" as const,
        note: {
          path: note.relative,
          title: notePresentation(note.relative, note.text).title,
          text: noteBody(note.text),
        },
      };
    }).pipe(
      Effect.scoped,
      Effect.catch((error) => Effect.succeed(publicFailure(error))),
    );
  });

  const search = Effect.fn("desktop.opensidian.search")(function* (
    rawQuery: string,
  ): Effect.fn.Return<OpensidianSearchResult, never, never> {
    if (!isQuery(rawQuery)) return failure("invalid-input");
    const query = rawQuery.trim().toLocaleLowerCase();
    return yield* Effect.gen(function* () {
      const base = yield* root();
      const queue = [{ folder: base.canonical, depth: 0 }];
      const notes: {
        path: string;
        title: string;
        excerpt: string;
        updated: number;
        score: number;
      }[] = [];
      let entries = 0;
      let scanned = 0;
      let bytes = 0;
      let skipped = 0;
      let limited = false;
      while (
        queue.length > 0 &&
        entries < MAX_ENTRIES &&
        scanned < MAX_NOTES &&
        bytes < MAX_SEARCH_BYTES
      ) {
        const current = queue.shift();
        if (!current) break;
        yield* assertRoot(base);
        if (
          (yield* fs.lstat(current.folder)).type !== "Directory" ||
          path.relative(yield* fs.realPath(current.folder), current.folder) !== ""
        ) {
          skipped++;
          continue;
        }
        const listing = yield* fs
          .readDirectoryEntries(current.folder)
          .pipe(
            Effect.catch((error) =>
              current.depth === 0 ? Effect.fail(error) : Effect.succeed(null),
            ),
          );
        if (!listing) {
          skipped++;
          continue;
        }
        for (const entry of listing) {
          entries++;
          if (entries > MAX_ENTRIES || scanned >= MAX_NOTES || bytes >= MAX_SEARCH_BYTES) {
            limited = true;
            break;
          }
          if (entry.name.startsWith(".")) continue;
          const target = path.join(current.folder, entry.name);
          if (entry.type === "Directory") {
            if (current.depth < MAX_DEPTH) queue.push({ folder: target, depth: current.depth + 1 });
            else limited = true;
          } else if (entry.type === "File" && /\.md$/i.test(entry.name)) {
            scanned++;
            const relative = path.relative(base.canonical, target).split(path.sep).join("/");
            const note = yield* readNote(base, relative).pipe(
              Effect.scoped,
              Effect.orElseSucceed(() => null),
            );
            if (!note) {
              skipped++;
              continue;
            }
            bytes += note.length;
            const presentation = notePresentation(relative, note.text, query);
            const titleMatch = presentation.title.toLocaleLowerCase().includes(query);
            if (
              query &&
              !titleMatch &&
              !relative.toLocaleLowerCase().includes(query) &&
              !noteBody(note.text).toLocaleLowerCase().includes(query)
            )
              continue;
            notes.push({
              path: relative,
              ...presentation,
              score: titleMatch ? 1 : 0,
              updated: Option.match(note.info.mtime, {
                onNone: () => 0,
                onSome: (date) => date.getTime(),
              }),
            });
          } else if (entry.type === "SymbolicLink") skipped++;
        }
      }
      notes.sort(
        (a, b) => b.score - a.score || b.updated - a.updated || a.path.localeCompare(b.path),
      );
      return {
        status: "ok" as const,
        notes: notes
          .slice(0, MAX_RESULTS)
          .map(({ path, title, excerpt }) => ({ path, title, excerpt })),
        limited: limited || queue.length > 0 || notes.length > MAX_RESULTS,
        skipped,
      };
    }).pipe(Effect.catch((error) => Effect.succeed(publicFailure(error))));
  });

  const save = Effect.fn("desktop.opensidian.save")(function* (
    input: OpensidianSaveInput,
  ): Effect.fn.Return<OpensidianSaveResult, never, never> {
    if (!isSaveInput(input) || !input.title.trim() || !input.text.trim())
      return failure("invalid-input");
    const title = input.title.replace(/[\r\n\x00-\x1f]/g, " ").trim();
    const text = `# ${title}\n\n${input.text}\n`;
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > OPENSIDIAN_MAX_NOTE_BYTES) return failure("too-large");
    return yield* Effect.gen(function* () {
      const base = yield* root();
      const stem = noteFilename(title);
      for (let suffix = 0; suffix < 1000; suffix++) {
        yield* assertRoot(base);
        const relative = `${stem}${suffix ? ` (${suffix + 1})` : ""}.md`;
        const target = path.join(base.canonical, relative);
        const written = yield* Effect.gen(function* () {
          const file = yield* fs.open(target, { flag: "wx", mode: 0o600, noFollow }).pipe(
            Effect.catchIf(
              (error) => error.reason._tag === "AlreadyExists",
              () => Effect.succeed(null),
            ),
          );
          if (!file) return false;
          yield* assertRoot(base);
          yield* file.writeAll(bytes);
          yield* file.sync;
          return true;
        }).pipe(Effect.scoped);
        if (written) return { status: "ok" as const, path: relative, title };
      }
      return failure("name-conflict");
    }).pipe(Effect.catch((error) => Effect.succeed(publicFailure(error))));
  });

  return { search, read, save };
});
