/* oxlint-disable shadcn/no-unknown-classes -- The video hook is defined in colocated CSS and used by persisted backgrounds. */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { T, useGT } from "gt-react";
import { ContrastIcon, FilmIcon, SquareIcon } from "lucide-react";
import "./graphiteAppearance.css";

const modeKey = "upcomputer.graphite.mode";
const opacityKey = "upcomputer.graphite.opacity";
const pauseKey = "upcomputer.graphite.paused";
const changeEvent = "graphite-appearance-change";
const bundledVideo = `${import.meta.env.BASE_URL}graphite-background.webm`;
const bundledPoster = `${import.meta.env.BASE_URL}graphite-background.jpg`;
const videoDatabaseName = "upcomputer-graphite-video";
const videoStoreName = "backgrounds";
const selectedVideoKey = "selected";
let selectedVideo: string | undefined;
let videoDatabase: Promise<IDBDatabase> | undefined;

function openVideoDatabase(): Promise<IDBDatabase> {
  return (videoDatabase ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(videoDatabaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(videoStoreName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}

async function readSelectedVideo(): Promise<Blob | undefined> {
  const database = await openVideoDatabase();
  return new Promise((resolve, reject) => {
    const request = database
      .transaction(videoStoreName)
      .objectStore(videoStoreName)
      .get(selectedVideoKey);
    request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : undefined);
    request.onerror = () => reject(request.error);
  });
}

async function writeSelectedVideo(video: Blob): Promise<void> {
  const database = await openVideoDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(videoStoreName, "readwrite");
    transaction.objectStore(videoStoreName).put(video, selectedVideoKey);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

function showSelectedVideo(video: Blob): void {
  if (selectedVideo) URL.revokeObjectURL(selectedVideo);
  selectedVideo = URL.createObjectURL(video);
  window.dispatchEvent(new Event(changeEvent));
}

function subscribe(listener: () => void) {
  window.addEventListener(changeEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

function readMode() {
  const mode = localStorage.getItem(modeKey);
  return mode === "solid" || mode === "glass" ? mode : "video";
}

function readOpacity() {
  const value = Number(localStorage.getItem(opacityKey) ?? 68);
  return Number.isFinite(value) ? Math.max(45, Math.min(100, value)) : 68;
}

function save(key: string, value: string) {
  localStorage.setItem(key, value);
  window.dispatchEvent(new Event(changeEvent));
}

export function useGraphiteAppearance() {
  return {
    mode: useSyncExternalStore(subscribe, readMode, () => "solid" as const),
    opacity: useSyncExternalStore(subscribe, readOpacity, () => 68),
  };
}

export function GraphiteVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const paused = useSyncExternalStore(subscribe, readPaused, () => false);
  const source = useSyncExternalStore(
    subscribe,
    () => selectedVideo ?? bundledVideo,
    () => bundledVideo,
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- restores the persisted video object URL when this background mounts.
  useEffect(() => {
    let active = true;
    void readSelectedVideo()
      .then((video) => {
        if (active && video) showSelectedVideo(video);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the mounted video element synchronized with visibility and playback controls.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      if (paused || document.hidden || reducedMotion.matches) video.pause();
      else void video.play().catch(() => {});
    };
    update();
    reducedMotion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      reducedMotion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [paused]);

  return (
    <video
      ref={videoRef}
      className="graphite-video absolute inset-0 z-[-1] h-full w-full object-cover pointer-events-none"
      aria-hidden="true"
      src={source}
      poster={bundledPoster}
      muted
      loop
      playsInline
      preload="auto"
    />
  );
}

function readPaused() {
  return localStorage.getItem(pauseKey) === "true";
}

export function GraphiteSettings() {
  const gt = useGT();
  const { mode, opacity } = useGraphiteAppearance();
  const paused = useSyncExternalStore(subscribe, readPaused, () => false);
  const modes = [
    { value: "solid", label: gt("Solid"), Icon: SquareIcon },
    { value: "glass", label: gt("Glass"), Icon: ContrastIcon },
    { value: "video", label: gt("Video"), Icon: FilmIcon },
  ];

  return (
    <fieldset className="my-4 space-y-3 rounded-lg border border-border p-4">
      <legend className="px-1">
        <T>Background</T>
      </legend>
      <div className="flex flex-wrap gap-2">
        {modes.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 aria-pressed:bg-accent"
            onClick={() => save(modeKey, value)}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-3">
        <T>Panel opacity</T>
        <input
          type="range"
          min={45}
          max={100}
          value={opacity}
          disabled={mode === "solid"}
          onChange={(event) => save(opacityKey, event.currentTarget.value)}
        />
        <span className="tabular-nums" aria-hidden>
          {opacity}%
        </span>
      </label>
      {mode === "video" ? (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={paused}
              onChange={(event) => save(pauseKey, String(event.currentTarget.checked))}
            />
            <T>Pause background video</T>
          </label>
          <label className="flex flex-wrap items-center gap-2">
            <T>Choose background video</T>
            <input
              type="file"
              accept="video/mp4,video/webm"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                event.currentTarget.value = "";
                void writeSelectedVideo(file)
                  .then(() => showSelectedVideo(file))
                  .catch(() => {});
              }}
            />
          </label>
        </div>
      ) : null}
    </fieldset>
  );
}
