import type { BrowserWindow } from "electron";

export const WINDOW_MOTION_CHANNEL = "desktop:window-motion";

export function installWindowMotion(window: BrowserWindow): void {
  let previous = window.getBounds();
  let lastTime = performance.now();
  const reset = () => {
    if (window.isDestroyed()) return;
    previous = window.getBounds();
    lastTime = performance.now();
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(WINDOW_MOTION_CHANNEL, { reset: true });
    }
  };
  const move = () => {
    if (window.isDestroyed()) return;
    const next = window.getBounds();
    const now = performance.now();
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const resized = next.width !== previous.width || next.height !== previous.height;
    const elapsed = Math.max(8, Math.min(64, now - lastTime));
    previous = next;
    lastTime = now;
    if (window.webContents.isDestroyed()) return;
    if (
      window.isMinimized() ||
      window.isMaximized() ||
      window.isFullScreen() ||
      resized ||
      Math.abs(dx) > 300 ||
      Math.abs(dy) > 300
    ) {
      window.webContents.send(WINDOW_MOTION_CHANNEL, { reset: true });
      return;
    }
    if (dx === 0 && dy === 0) return;
    window.webContents.send(WINDOW_MOTION_CHANNEL, {
      x: Math.max(-40, Math.min(40, (dx * 16) / elapsed)),
      y: Math.max(-40, Math.min(40, (dy * 16) / elapsed)),
    });
  };
  window.on("move", move);
  window.on("resize", reset);
  window.on("minimize", reset);
  window.on("maximize", reset);
  window.on("enter-full-screen", reset);
  window.once("closed", () => {
    window.removeListener("move", move);
    window.removeListener("resize", reset);
    window.removeListener("minimize", reset);
    window.removeListener("maximize", reset);
    window.removeListener("enter-full-screen", reset);
  });
}
