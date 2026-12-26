import { useState } from "react";
import { T } from "gt-react";
import { Button } from "../ui/button";

export type ModelSourceFilter = "all" | "natbox" | "anymodel";

export function isNatboxModel(model: { driverKind: string; slug: string }) {
  return (
    model.driverKind === "opencode" &&
    (model.slug.startsWith("openai/") || model.slug.startsWith("natbox/"))
  );
}

export function isAnyModel(model: { driverKind: string; slug: string }) {
  return model.driverKind === "opencode" && model.slug.startsWith("anymodel/");
}

export function useModelSourceFilter(environmentId: string | null) {
  const scope = environmentId ?? "local";
  const key = `upcomputer.model-picker.source.v1:${scope}`;
  const legacyKey = `upcomputer.model-picker.natbox.v1:${scope}`;
  const [source, setSource] = useState<ModelSourceFilter>(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored === "natbox" || stored === "anymodel" || stored === "all") return stored;
      return localStorage.getItem(legacyKey) === "true" ? "natbox" : "all";
    } catch {
      return "all";
    }
  });
  const select = (value: ModelSourceFilter) => {
    setSource(value);
    try {
      localStorage.setItem(key, value);
    } catch {
      // Filtering still works if browser storage is unavailable.
    }
  };
  return { source, select };
}

export function NatboxModelFilter(props: {
  source: ModelSourceFilter;
  canFilterNatbox: boolean;
  canFilterAnyModel: boolean;
  onSelect: (value: ModelSourceFilter) => void;
}) {
  return (
    <div
      className="flex shrink-0 items-center gap-1 border-b border-border/70 px-2 py-1.5"
      data-natbox-filter
    >
      <Button
        type="button"
        size="compact"
        variant={props.source === "all" ? "secondary" : "ghost"}
        aria-pressed={props.source === "all"}
        onClick={() => props.onSelect("all")}
      >
        <T>All APIs</T>
      </Button>
      <Button
        type="button"
        size="compact"
        variant={props.source === "natbox" ? "secondary" : "ghost"}
        aria-pressed={props.source === "natbox"}
        disabled={!props.canFilterNatbox}
        onClick={() => props.onSelect("natbox")}
      >
        <T>Natbox only</T>
      </Button>
      <Button
        type="button"
        size="compact"
        variant={props.source === "anymodel" ? "secondary" : "ghost"}
        aria-pressed={props.source === "anymodel"}
        disabled={!props.canFilterAnyModel}
        onClick={() => props.onSelect("anymodel")}
      >
        <T>AnyModel only</T>
      </Button>
    </div>
  );
}
