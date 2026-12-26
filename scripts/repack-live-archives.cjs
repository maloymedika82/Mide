const fs = require("fs");
const path = require("path");
const os = require("os");
const asar = require(
  path.join(
    __dirname,
    "..",
    "node_modules",
    ".pnpm",
    "@electron+asar@4.3.0",
    "node_modules",
    "@electron",
    "asar",
    "lib",
    "asar.js",
  ),
);

const root = path.resolve(__dirname, "..");
const resources = path.join(process.env.LOCALAPPDATA, "Programs", "upcomputer", "resources");
const temp = path.join(process.env.LOCALAPPDATA, "Temp", "opencode");

function rm(p) {
  fs.rmSync(p, { recursive: true, force: true });
}
function cp(src, dst) {
  rm(dst);
  fs.cpSync(src, dst, { recursive: true });
}
function pack(source, output) {
  return asar.createPackageWithOptions(source, output, {});
}

const appAsar = path.join(resources, "app.asar");
const serverAsar = path.join(resources, "server.asar");
const appStage = fs.mkdtempSync(path.join(os.tmpdir(), "up-app-"));
const serverStage = fs.mkdtempSync(path.join(os.tmpdir(), "up-server-"));
const stagedApp = path.join(temp, "live-new-app.asar");
const stagedServer = path.join(temp, "live-new-server.asar");

(async () => {
  rm(stagedApp);
  rm(stagedServer);
  asar.extractAll(appAsar, appStage);
  asar.extractAll(serverAsar, serverStage);
  cp(
    path.join(root, "apps", "desktop", "dist-electron"),
    path.join(appStage, "apps", "desktop", "dist-electron"),
  );
  cp(path.join(root, "apps", "server", "dist"), path.join(serverStage, "apps", "server", "dist"));
  await pack(appStage, stagedApp);
  await pack(serverStage, stagedServer);
  console.log(
    JSON.stringify({
      stagedApp,
      stagedServer,
      appBytes: fs.statSync(stagedApp).size,
      serverBytes: fs.statSync(stagedServer).size,
    }),
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
