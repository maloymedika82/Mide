import type { ProviderInstanceId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { BotIcon, CheckIcon, CodeIcon, CompassIcon, ShieldCheckIcon } from "lucide-react";
import { cn } from "~/lib/utils";
import type { ProviderInstanceEntry } from "../../providerInstances";
import {
  ORCHESTRATION_ROLES,
  type OrchestrationPreset,
  type OrchestrationRole,
} from "../../orchestrationPreset";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { getDisplayModelName, type ModelEsque } from "./providerIconUtils";
import { resolveModelPickerSelectedModel } from "./ModelPickerContent";
import {
  WorkflowWorkspace,
  type WorkflowWorkspaceProps,
} from "../../orchestrationRuntime/WorkflowWorkspace";

const ROLE_ICONS: Record<OrchestrationRole, typeof CompassIcon> = {
  main: CompassIcon,
  coder: CodeIcon,
  evaluator: ShieldCheckIcon,
};

export function OrchestrationPanel(props: {
  preset: OrchestrationPreset | null;
  instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<ModelEsque>>;
  activeRole: OrchestrationRole | null;
  onSelectRole: (role: OrchestrationRole) => void;
  onApplyMain: () => void;
  onClear: () => void;
  runtime?: WorkflowWorkspaceProps;
}) {
  const gt = useGT();
  const roleCopy: Record<OrchestrationRole, { name: string; description: string }> = {
    main: {
      name: gt("Conductor"),
      description: gt("Plans the steps and leads the task"),
    },
    coder: {
      name: gt("Coder"),
      description: gt("Writes and edits code"),
    },
    evaluator: {
      name: gt("Critic"),
      description: gt("Reviews the result and finds mistakes"),
    },
  };

  return (
    <div className="flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3 p-3">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <BotIcon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-medium leading-snug">{gt("Orchestration")}</div>
          <div className="mt-0.5 text-xs leading-snug text-muted-foreground">
            {gt("Three roles for one request. The preset is stored on this device.")}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {ORCHESTRATION_ROLES.map((role, index) => {
          const seat = props.preset?.[role] ?? null;
          const entry = seat
            ? props.instanceEntries.find((candidate) => candidate.instanceId === seat.instanceId)
            : undefined;
          const model = seat
            ? resolveModelPickerSelectedModel({
                driverKind: entry?.driverKind,
                model: seat.model,
                options: props.modelOptionsByInstance.get(seat.instanceId) ?? [],
              })
            : undefined;
          const modelName = model ? getDisplayModelName(model) : (seat?.model ?? gt("Not chosen"));
          const RoleIcon = ROLE_ICONS[role];
          const isActive = props.activeRole === role;

          return (
            <button
              key={role}
              type="button"
              onClick={() => props.onSelectRole(role)}
              aria-current={isActive ? "true" : undefined}
              className={cn(
                "group flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2 py-2 text-left transition-colors hover:border-border/70 hover:bg-muted/60 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset",
                isActive && "border-border/70 bg-muted/60",
              )}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground group-hover:text-foreground">
                <RoleIcon className="size-3.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{index + 1}</span>
                  <span className="truncate text-sm font-medium">{roleCopy[role].name}</span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                  {roleCopy[role].description}
                </span>
              </span>
              <span className="flex min-w-0 max-w-40 shrink items-center gap-1.5 rounded-md border border-border/70 bg-background/70 px-2 py-1">
                {entry ? (
                  <ProviderInstanceIcon
                    driverKind={entry.driverKind}
                    displayName={entry.displayName}
                    accentColor={entry.accentColor}
                    acpRegistryAgentId={entry.acpRegistryAgentId}
                    acpRegistryIconUrl={entry.acpRegistryIconUrl}
                    className="size-3.5 shrink-0"
                    iconClassName="size-3.5"
                  />
                ) : (
                  <CheckIcon
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    "truncate text-xs",
                    seat ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {seat ? modelName : gt("Choose model")}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 border-t border-border/70 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={props.onClear}
            disabled={props.preset === null}
            className="rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            {gt("Clear")}
          </button>
          <button
            type="button"
            onClick={props.onApplyMain}
            disabled={props.preset === null}
            className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-40"
          >
            {gt("Make main")}
          </button>
        </div>
        <div className="text-xs leading-snug text-muted-foreground">
          {gt("The main model becomes the chat's current model.")}
        </div>
      </div>
      {props.runtime && (
        <div className="border-t border-border pt-3">
          <WorkflowWorkspace {...props.runtime} />
        </div>
      )}
    </div>
  );
}
