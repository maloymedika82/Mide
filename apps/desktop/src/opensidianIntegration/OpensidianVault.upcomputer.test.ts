import { assert, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
// @effect-diagnostics-next-line nodeBuiltinImport:off -- Effect's symlink API has no Windows junction type; this test needs an unprivileged junction.
import * as NodeFSP from "node:fs/promises";

import { makeOpensidianVault, noteBody, noteFilename } from "./OpensidianVault.ts";
import { OPENSIDIAN_MAX_NOTE_BYTES } from "./schemas.ts";

it.effect("finds meaningful titles and snippets without searching or returning frontmatter", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    yield* fs.makeDirectory(path.join(root, "Folder"));
    yield* fs.makeDirectory(path.join(root, ".obsidian"));
    yield* fs.writeFileString(path.join(root, ".obsidian", "secret.md"), "hidden");
    yield* fs.writeFileString(
      path.join(root, "Folder", "file.md"),
      "\uFEFF---\r\ntoken: metadata-secret\r\n---\r\n# Useful title\r\nA [[Project|project]] with a searchable needle.\n",
    );
    const vault = yield* makeOpensidianVault(root);
    const found = yield* vault.search("needle");
    assert.strictEqual(found.status, "ok");
    if (found.status !== "ok") return;
    assert.deepEqual(found.notes, [
      {
        path: "Folder/file.md",
        title: "Useful title",
        excerpt: "Useful title A project with a searchable needle.",
      },
    ]);
    assert.deepEqual(yield* vault.search("metadata-secret"), {
      status: "ok",
      notes: [],
      limited: false,
      skipped: 0,
    });
    const note = yield* vault.read("Folder/file.md");
    assert.strictEqual(note.status, "ok");
    if (note.status === "ok") {
      assert.notInclude(note.note.text, "metadata-secret");
      assert.include(note.note.text, "[[Project|project]]");
    }
    if ((yield* HostProcess.Platform) === "win32") {
      const lowerCase = yield* vault.read("folder/FILE.MD");
      assert.strictEqual(lowerCase.status, "ok");
    }
    assert.strictEqual(noteBody("---\nprivate: value\n"), "");
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect("rejects traversal, junctions, a linked root, missing and oversized notes", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const temp = yield* fs.makeTempDirectoryScoped();
    const root = path.join(temp, "vault");
    const outside = path.join(temp, "outside");
    yield* fs.makeDirectory(root);
    yield* fs.makeDirectory(outside);
    const empty = yield* makeOpensidianVault(root);
    assert.deepEqual(yield* empty.search(""), {
      status: "ok",
      notes: [],
      limited: false,
      skipped: 0,
    });
    yield* fs.writeFileString(path.join(outside, "secret.md"), "must stay outside");
    const platform = yield* HostProcess.Platform;
    yield* Effect.promise(() =>
      NodeFSP.symlink(
        outside,
        path.join(root, "escape"),
        platform === "win32" ? "junction" : "dir",
      ),
    );
    yield* Effect.promise(() =>
      NodeFSP.symlink(
        root,
        path.join(temp, "linked-root"),
        platform === "win32" ? "junction" : "dir",
      ),
    );
    const vault = yield* makeOpensidianVault(root);
    for (const input of [
      "../outside/secret.md",
      "..\\outside\\secret.md",
      "C:\\outside\\secret.md",
      "/outside/secret.md",
      "x.md:secret",
      ".obsidian/secret.md",
      "sub/../secret.md",
    ]) {
      assert.deepEqual(yield* vault.read(input), { status: "error", reason: "invalid-path" });
    }
    assert.deepEqual(yield* vault.read("escape/secret.md"), {
      status: "error",
      reason: "unsafe-path",
    });
    assert.deepEqual(yield* vault.search("must stay outside"), {
      status: "ok",
      notes: [],
      limited: false,
      skipped: 1,
    });
    const linked = yield* makeOpensidianVault(path.join(temp, "linked-root"));
    assert.deepEqual(yield* linked.read("secret.md"), { status: "error", reason: "unsafe-path" });
    assert.deepEqual(yield* linked.save({ title: "answer", text: "secret" }), {
      status: "error",
      reason: "unsafe-path",
    });
    assert.deepEqual(yield* vault.read("gone.md"), { status: "error", reason: "not-found" });
    yield* fs.writeFileString(
      path.join(root, "large.md"),
      "x".repeat(OPENSIDIAN_MAX_NOTE_BYTES + 1),
    );
    assert.deepEqual(yield* vault.read("large.md"), { status: "error", reason: "too-large" });
    yield* fs.writeFileString(path.join(root, "growth.md"), "small");
    const growingFs = {
      ...fs,
      open: Effect.fn("test.opensidian.growingFile")(function* (
        target: string,
        options: Parameters<typeof fs.open>[1],
      ) {
        const file = yield* fs.open(target, options);
        if (target.endsWith("growth.md")) {
          yield* fs.writeFileString(target, "x".repeat(OPENSIDIAN_MAX_NOTE_BYTES + 1));
        }
        return file;
      }),
    } satisfies FileSystem.FileSystem;
    const growingVault = yield* makeOpensidianVault(root).pipe(
      Effect.provideService(FileSystem.FileSystem, growingFs),
    );
    assert.deepEqual(yield* growingVault.read("growth.md"), {
      status: "error",
      reason: "too-large",
    });
    const missing = yield* makeOpensidianVault(path.join(temp, "missing"));
    assert.deepEqual(yield* missing.search(""), { status: "error", reason: "missing-vault" });
    assert.deepEqual(yield* missing.save({ title: "answer", text: "body" }), {
      status: "error",
      reason: "missing-vault",
    });
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "saves concurrent new notes without overwriting existing case-insensitive names or following a collision junction",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(path.join(root, "Answer.md"), "existing");
      const vault = yield* makeOpensidianVault(root);
      const saved = yield* Effect.all(
        [
          vault.save({ title: "Answer", text: "first [[Project]]" }),
          vault.save({ title: "Answer", text: "second [[Task]]" }),
        ],
        { concurrency: "unbounded" },
      );
      const names = saved.flatMap((result) => (result.status === "ok" ? [result.path] : [])).sort();
      assert.deepEqual(names, ["Answer (2).md", "Answer (3).md"]);
      assert.strictEqual(yield* fs.readFileString(path.join(root, "Answer.md")), "existing");
      const bodies = yield* Effect.forEach(names, (name) =>
        fs.readFileString(path.join(root, name)),
      );
      assert.isTrue(bodies.some((body) => body.includes("[[Project]]")));
      assert.isTrue(bodies.some((body) => body.includes("[[Task]]")));
      if ((yield* HostProcess.Platform) === "win32") {
        const lowerCase = yield* vault.save({ title: "answer", text: "third" });
        assert.strictEqual(lowerCase.status, "ok");
        if (lowerCase.status === "ok") assert.strictEqual(lowerCase.path, "answer (4).md");
      }
      assert.deepEqual(
        yield* vault.save({ title: "large", text: "я".repeat(OPENSIDIAN_MAX_NOTE_BYTES / 2) }),
        { status: "error", reason: "too-large" },
      );
      assert.deepEqual(yield* vault.save({ title: "  ", text: "body" }), {
        status: "error",
        reason: "invalid-input",
      });
      assert.notMatch(noteFilename("../../CON"), /[\\/]/);
      assert.strictEqual(noteFilename("CON"), "Note CON");
      assert.notMatch(noteFilename("../../hidden"), /^\./);
      const outside = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(path.join(outside, "keep.md"), "unchanged");
      yield* Effect.promise(() =>
        NodeFSP.symlink(outside, path.join(root, "blocked.md"), "junction"),
      );
      const blocked = yield* vault.save({ title: "blocked", text: "safe new note" });
      assert.strictEqual(blocked.status, "ok");
      if (blocked.status === "ok") assert.strictEqual(blocked.path, "blocked (2).md");
      assert.deepEqual(yield* fs.readDirectory(outside), ["keep.md"]);
      assert.strictEqual(yield* fs.readFileString(path.join(outside, "keep.md")), "unchanged");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
