import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render";
import { GraphiteSettings, GraphiteVideo } from "./GraphiteAppearance";

const videoDatabaseName = "upcomputer-graphite-video";
const videoStoreName = "backgrounds";
const selectedVideoKey = "selected";

const bundledVideo = "/graphite-background.webm";

function deleteVideoDatabase() {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(videoDatabaseName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function readPersistedBlob(): Promise<Blob | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(videoDatabaseName, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(videoStoreName);
    open.onsuccess = () => {
      const request = open.result
        .transaction(videoStoreName)
        .objectStore(videoStoreName)
        .get(selectedVideoKey);
      request.onsuccess = () =>
        resolve(request.result instanceof Blob ? request.result : undefined);
      request.onerror = () => reject(request.error);
    };
    open.onerror = () => reject(open.error);
  });
}

async function blobBytes(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  return await response.arrayBuffer();
}

// A fresh module instance stands in for an app restart: it starts with no in-memory
// selection and must recover the chosen video from IndexedDB on mount.
async function freshGraphiteModule() {
  const source = new URL("./GraphiteAppearance.tsx", import.meta.url);
  source.searchParams.set("document", crypto.randomUUID());
  return import(/* @vite-ignore */ source.href) as Promise<typeof import("./GraphiteAppearance")>;
}

describe("GraphiteAppearance selected video persistence", () => {
  it("restores the chosen background video after a restart from IndexedDB", async () => {
    await deleteVideoDatabase();
    localStorage.setItem("upcomputer.graphite.mode", "video");

    const bytes = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04]);
    const chosen = new File([bytes], "chosen.webm", { type: "video/webm" });

    await using screen = await render(
      <>
        <GraphiteVideo />
        <GraphiteSettings />
      </>,
    );
    const input = screen.container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const video = () => screen.container.querySelector<HTMLVideoElement>("video")!;

    // The default is the bundled video.
    expect(new URL(video().src).pathname).toBe(bundledVideo);

    await userEvent.upload(input, chosen);

    await vi.waitFor(
      () => {
        expect(video().src).toMatch(/^blob:/);
      },
      { timeout: 5000 },
    );
    const selectedSrc = video().src;
    expect(await blobBytes(selectedSrc)).toEqual(await chosen.arrayBuffer());

    // The choice is committed to IndexedDB.
    await vi.waitFor(async () => expect(await readPersistedBlob()).toBeInstanceOf(Blob), {
      timeout: 5000,
    });

    // A fresh module (a "restart") has no in-memory selection and must restore it on mount.
    const restarted = await freshGraphiteModule();
    await using restartedScreen = await render(<restarted.GraphiteVideo />);
    const restartedVideo = () =>
      restartedScreen.container.querySelector<HTMLVideoElement>("video")!;

    await vi.waitFor(
      () => {
        expect(restartedVideo().src).toMatch(/^blob:/);
      },
      { timeout: 5000 },
    );
    expect(restartedVideo().src).not.toBe(bundledVideo);
    expect(await blobBytes(restartedVideo().src)).toEqual(await chosen.arrayBuffer());
  });
});
