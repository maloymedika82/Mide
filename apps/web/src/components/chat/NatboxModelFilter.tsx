import { useState } from "react";
import { T } from "gt-react";
import { Button } from "../ui/button";

export function isNatboxModel(model: { driverKind: string; slug: string }) {
  // This installation routes OpenCode's openai provider through Natbox.
  return model.driverKind === "opencode" && model.slug.startsWith("openai/");
}

export function useNatboxModelFilter(environmentId: string | null) {
  const key = `upcomputer.model-picker.natbox.v1:${environmentId ?? "local"}`;
  const [onlyNatbox, setOnlyNatbox] = useState(() => {
    try {
      return localStorage.getItem(key) === "true";
    } catch {
      return false;
    }
  });
  const select = (value: boolean) => {
    setOnlyNatbox(value);
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // Filtering still works if browser storage is unavailable.
    }
  };
  return { onlyNatbox, select };
}

export function NatboxModelFilter(props: {
  onlyNatbox: boolean;
  onSelect: (value: boolean) => void;
}) {
  return (
    <div
      className="flex shrink-0 items-center gap-1 border-b border-border/70 px-2 py-1.5"
      data-natbox-filter
    >
      <Button
        type="button"
        size="compact"
        variant={props.onlyNatbox ? "ghost" : "secondary"}
        aria-pressed={!props.onlyNatbox}
        onClick={() => props.onSelect(false)}
      >
        <T>All APIs</T>
      </Button>
      <Button
        type="button"
        size="compact"
        variant={props.onlyNatbox ? "secondary" : "ghost"}
        aria-pressed={props.onlyNatbox}
        onClick={() => props.onSelect(true)}
      >
        <T>Natbox only</T>
      </Button>
    </div>
  );
}
