import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";

import { makeIpcMethod } from "../ipc/DesktopIpc.ts";
import { makeOpensidianVault } from "./OpensidianVault.ts";
import {
  OPENSIDIAN_CHANNELS,
  OpensidianNotePath,
  OpensidianQuery,
  OpensidianReadResult,
  OpensidianSaveInput,
  OpensidianSaveResult,
  OpensidianSearchResult,
} from "./schemas.ts";

const fixedVault = Effect.gen(function* () {
  const path = yield* Path.Path;
  if ((yield* HostProcess.Platform) !== "win32") return null;
  return yield* makeOpensidianVault(path.join(yield* HostProcess.HomeDirectory, "maloy"));
});

export const searchOpensidian = makeIpcMethod({
  channel: OPENSIDIAN_CHANNELS.search,
  payload: OpensidianQuery,
  result: OpensidianSearchResult,
  handler: Effect.fn("desktop.ipc.searchOpensidian")(function* (query) {
    const vault = yield* fixedVault;
    return vault
      ? yield* vault.search(query)
      : { status: "error" as const, reason: "unavailable" as const };
  }),
});

export const readOpensidianNote = makeIpcMethod({
  channel: OPENSIDIAN_CHANNELS.read,
  payload: OpensidianNotePath,
  result: OpensidianReadResult,
  handler: Effect.fn("desktop.ipc.readOpensidianNote")(function* (relative) {
    const vault = yield* fixedVault;
    return vault
      ? yield* vault.read(relative)
      : { status: "error" as const, reason: "unavailable" as const };
  }),
});

export const saveOpensidianNote = makeIpcMethod({
  channel: OPENSIDIAN_CHANNELS.save,
  payload: OpensidianSaveInput,
  result: OpensidianSaveResult,
  handler: Effect.fn("desktop.ipc.saveOpensidianNote")(function* (input) {
    const vault = yield* fixedVault;
    return vault
      ? yield* vault.save(input)
      : { status: "error" as const, reason: "unavailable" as const };
  }),
});

export const opensidianIpcMethods = [searchOpensidian, readOpensidianNote, saveOpensidianNote];
