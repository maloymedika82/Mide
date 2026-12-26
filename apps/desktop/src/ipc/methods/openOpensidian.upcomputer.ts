// @effect-diagnostics nodeBuiltinImport:off processEnvInEffect:off -- Launches one fixed installed GUI executable with no renderer-supplied path or arguments.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import * as IpcChannels from "../channels.ts";
import * as DesktopIpc from "../DesktopIpc.ts";

export const openOpensidian = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.OPEN_OPENSIDIAN_CHANNEL,
  payload: Schema.Void,
  result: Schema.Boolean,
  handler: Effect.fn("desktop.ipc.openOpensidian")(function* () {
    const localAppData = process.env.LOCALAPPDATA;
    const userProfile = process.env.USERPROFILE;
    if ((yield* HostProcess.Platform) !== "win32" || !localAppData || !userProfile) return false;
    const executable = NodePath.join(localAppData, "Programs", "Opensidian", "opensidian.exe");
    const vault = NodePath.join(userProfile, "maloy");
    if (!NodeFS.existsSync(executable) || !NodeFS.existsSync(vault)) return false;

    return yield* Effect.promise(
      () =>
        new Promise<boolean>((resolve) => {
          const { ELECTRON_RUN_AS_NODE: _runAsNode, ...environment } = process.env;
          const child = NodeChildProcess.spawn(executable, [vault], {
            detached: true,
            stdio: "ignore",
            windowsHide: false,
            env: environment,
          });
          child.once("error", () => resolve(false));
          child.once("spawn", () => {
            child.unref();
            resolve(true);
          });
        }),
    );
  }),
});
