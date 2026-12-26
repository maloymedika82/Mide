import type { ModelSelection } from "@t3tools/contracts";

/** The three seats of an orchestration preset. */
export type OrchestrationRole = "main" | "coder" | "evaluator";

export type OrchestrationSeat = ModelSelection;

export type OrchestrationPreset = Record<OrchestrationRole, OrchestrationSeat>;

export const ORCHESTRATION_ROLES: ReadonlyArray<OrchestrationRole> = ["main", "coder", "evaluator"];

const STORAGE_KEY = "upcomputer.orchestration.preset.v1";

function isSeat(value: unknown): value is OrchestrationSeat {
  if (typeof value !== "object" || value === null) return false;
  const seat = value as { instanceId?: unknown; model?: unknown };
  return typeof seat.instanceId === "string" && typeof seat.model === "string";
}

/** Reads the saved preset, ignoring anything written by an older or broken build. */
export function readOrchestrationPreset(): OrchestrationPreset | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const candidate = parsed as Partial<Record<OrchestrationRole, unknown>>;
    if (!ORCHESTRATION_ROLES.every((role) => isSeat(candidate[role]))) return null;
    return {
      main: candidate.main as OrchestrationSeat,
      coder: candidate.coder as OrchestrationSeat,
      evaluator: candidate.evaluator as OrchestrationSeat,
    };
  } catch {
    return null;
  }
}

export function writeOrchestrationPreset(preset: OrchestrationPreset | null): void {
  if (typeof localStorage === "undefined") return;
  try {
    if (preset === null) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preset));
  } catch {
    // A full or blocked storage must not break the picker.
  }
}
