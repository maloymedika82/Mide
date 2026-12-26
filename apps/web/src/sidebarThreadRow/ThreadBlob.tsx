/* oxlint-disable shadcn/no-unknown-classes -- The blob animation hooks are defined in ThreadBlob.css. */
import type { CSSProperties } from "react";
import "./ThreadBlob.css";

const silhouettes = [
  "M10 1.5C14.7 1.5 18.4 5.3 18.4 10c0 5-3.7 8.5-8.4 8.5S1.6 15 1.6 10C1.6 5.3 5.3 1.5 10 1.5Z",
  "M9.6 1.3c2.2 0 3.6 3.4 4.9 6.3 1.2 2.8 3.7 5.3 2.3 8.2-1.2 2.8-4.4 3.2-7.2 3.2-3.1 0-6.1-.5-7.4-3.4-1.5-3.2 1.1-5.7 2.4-8.4 1.4-2.9 2.8-5.9 5-5.9Z",
  "M5.7 2.3c3.1-1.3 3.9 1.5 7.5.1 2.9-1.1 4.9 1.6 4.9 4.5 0 3.9-2.3 4.3-1.7 7.5.6 3.1-3 4.7-6.2 4.2-3.1-.4-6.8.1-7.6-3.1-.8-3.3-2.4-4.4-1.5-7.4.8-2.7 2-4 4.2-4.8Z",
  "M5.6 5.2c.5-3.3 3.1-4.2 5.1-3.6 1.4-1 4.2-.1 4.4 2 2.8.1 4 2.7 2.7 5 1.8 2.2.2 5.3-2.3 5.2-.2 3.5-3.7 4.9-6.2 3.3-2.6 1-5.8-.5-5.4-3.5-2.1-1.2-2.4-4.7-.1-6.4-.3-2 1.1-3.1 2.5-2.6Z",
  "M8.8 1.9c3.3-1.4 7.1-.4 8.2 3.2 1 3.1-1.3 4.6.3 7.6 1.2 2.4-.6 5.2-3.6 5.4-2.8.2-4.8-1.4-7.4-.2-3.8 1.8-6.7-1.1-5.1-4.7 1.2-2.6.6-4.2.8-6.3.2-2.4 2.3-3.1 4.2-3.5Z",
] as const;

const colors = [
  "var(--accent)",
  "var(--info)",
  "var(--success)",
  "var(--warning)",
  "var(--update)",
] as const;

function appearanceIndex(key: string): number {
  let hash = 2166136261;
  for (let index = 0; index < key.length; index++) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

export function ThreadBlob({
  threadKey,
  working,
}: {
  readonly threadKey: string;
  readonly working: boolean;
}) {
  const appearance = appearanceIndex(threadKey);
  return (
    <svg
      aria-hidden="true"
      data-thread-blob=""
      data-blob-shape={appearance % silhouettes.length}
      data-working={working ? "" : undefined}
      viewBox="0 0 20 20"
      className="size-4 shrink-0"
      style={
        {
          "--blob-color": colors[Math.floor(appearance / silhouettes.length) % colors.length],
        } as CSSProperties
      }
    >
      <path
        className="thread-blob-body"
        d={silhouettes[appearance % silhouettes.length]}
        fill="var(--blob-color)"
      />
      <g className="thread-blob-eyes" fill="currentColor">
        <circle cx="7.4" cy="9.4" r="1.1" />
        <circle cx="12.6" cy="9.4" r="1.1" />
      </g>
    </svg>
  );
}
