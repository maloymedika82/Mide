import type { ModelSelection, ThreadId } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectPopup,
  SelectItem,
} from "../components/ui/select";
import type { OrchestrationPreset } from "../orchestrationPreset";
import { WorkflowController } from "./controller";

export interface WorkflowModelChoice {
  readonly key: string;
  readonly label: string;
  readonly selection: ModelSelection;
}

export interface WorkflowWorkspaceProps {
  readonly controller: WorkflowController;
  readonly models: ReadonlyArray<WorkflowModelChoice>;
  readonly preset?: OrchestrationPreset | null;
  readonly sourceThreadId?: ThreadId;
  readonly canOperate: boolean;
  readonly onOpenThread: (threadId: ThreadId) => void;
}

function WorkflowSelect(props: {
  readonly label: string;
  readonly value: string;
  readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>;
  readonly onChange: (value: string) => void;
}) {
  return (
    <Select
      value={props.value}
      items={props.options}
      onValueChange={(value) => props.onChange(value ?? "")}
    >
      <SelectTrigger aria-label={props.label}>
        <SelectValue />
      </SelectTrigger>
      <SelectPopup>
        {props.options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

export function WorkflowWorkspace(props: WorkflowWorkspaceProps) {
  const gt = useGT();
  const state = useSyncExternalStore(props.controller.subscribe, props.controller.getSnapshot);
  const [mode, setMode] = useState<"orchestration" | "council">("orchestration");
  const [prompt, setPrompt] = useState("");
  const [selected, setSelected] = useState<
    ReadonlyArray<{ readonly id: string; readonly modelKey: string }>
  >(() =>
    ["main", "coder", "evaluator"].map((role) => {
      const seat = props.preset?.[role as keyof OrchestrationPreset];
      return {
        id: role,
        modelKey:
          props.models.find(
            (choice) =>
              choice.selection.instanceId === seat?.instanceId &&
              choice.selection.model === seat?.model,
          )?.key ?? "",
      };
    }),
  );
  const [synthesis, setSynthesis] = useState("");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Subscribe to persisted server runs while this workspace is mounted.
  useEffect(() => {
    void props.controller.refresh();
    return props.controller.disconnect;
  }, [props.controller]);
  const run = state.selectedRun;
  const running = run?.status === "running" || run?.status === "cancelling";
  const seats = selected.map(
    (seat) => props.models.find((choice) => choice.key === seat.modelKey)?.selection,
  );
  const completeSelection = seats.every((seat) => seat !== undefined) && selected.length >= 2;
  const statusCopy = {
    running: gt("Running"),
    cancelling: gt("Stopping"),
    completed: gt("Completed"),
    needs_changes: gt("Changes requested"),
    partial: gt("Some models failed"),
    failed: gt("Failed"),
    cancelled: gt("Cancelled"),
    pending: gt("Waiting"),
    starting: gt("Starting"),
    skipped: gt("Skipped"),
  };
  const roleLabels = [gt("Conductor"), gt("Coder"), gt("Critic")];
  const modelOptions = [
    { value: "", label: gt("Choose model") },
    ...props.models.map((choice) => ({ value: choice.key, label: choice.label })),
  ];

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label={gt("Orchestration and council")}>
      <div className="flex flex-wrap gap-2">
        <Button
          variant={mode === "orchestration" ? "default" : "outline"}
          onClick={() => {
            setMode("orchestration");
            setSelected((current) =>
              ["main", "coder", "evaluator"].map((id, at) => current[at] ?? { id, modelKey: "" }),
            );
          }}
        >
          {gt("Orchestration")}
        </Button>
        <Button
          variant={mode === "council" ? "default" : "outline"}
          onClick={() => setMode("council")}
        >
          {gt("Council")}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {mode === "orchestration"
          ? gt(
              "The conductor plans, the coder implements, and the critic checks. Each stage opens a thread with approval required.",
            )
          : gt(
              "Models answer independently. Up to two run at once. An optional final model combines their answers.",
            )}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {selected.map((seat, index) => (
          <div key={seat.id} className="flex min-w-0 flex-col gap-1 text-sm">
            {mode === "orchestration" ? roleLabels[index] : `${gt("Member")} ${index + 1}`}
            <WorkflowSelect
              label={mode === "orchestration" ? roleLabels[index]! : `${gt("Member")} ${index + 1}`}
              value={seat.modelKey}
              options={modelOptions}
              onChange={(next) =>
                setSelected((current) =>
                  current.map((value) =>
                    value.id === seat.id ? { ...value, modelKey: next } : value,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>
      {mode === "council" && (
        <div className="flex flex-wrap items-end gap-3">
          <Button
            variant="outline"
            disabled={selected.length >= 6}
            onClick={() =>
              setSelected((current) => [
                ...current,
                { id: `member-${current.length + 1}`, modelKey: "" },
              ])
            }
          >
            {gt("Add member")}
          </Button>
          <Button
            variant="outline"
            disabled={selected.length <= 2}
            onClick={() => setSelected((current) => current.slice(0, -1))}
          >
            {gt("Remove member")}
          </Button>
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            {gt("Synthesis")}
            <WorkflowSelect
              label={gt("Synthesis")}
              value={synthesis}
              onChange={setSynthesis}
              options={[{ value: "", label: gt("No synthesis") }, ...modelOptions.slice(1)]}
            />
          </div>
        </div>
      )}
      <Textarea
        aria-label={gt("Request")}
        value={prompt}
        maxLength={24_000}
        placeholder={gt("Describe the task or question")}
        onChange={(event) => setPrompt(event.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={
            !props.canOperate || state.busy || !prompt.trim() || !completeSelection || running
          }
          onClick={() => {
            if (seats.some((seat) => seat === undefined)) return;
            const combine =
              mode === "council"
                ? props.models.find((choice) => choice.key === synthesis)?.selection
                : undefined;
            void props.controller.start({
              prompt,
              mode,
              seats: seats as ReadonlyArray<ModelSelection>,
              ...(props.sourceThreadId ? { sourceThreadId: props.sourceThreadId } : {}),
              ...(combine ? { synthesis: combine } : {}),
            });
          }}
        >
          {gt("Start run")}
        </Button>
        <Button variant="outline" onClick={() => void props.controller.refresh()}>
          {gt("Refresh")}
        </Button>
        {running && run && (
          <Button
            variant="outline"
            disabled={!props.canOperate || state.busy}
            onClick={() => void props.controller.cancel(run.id)}
          >
            {gt("Stop run")}
          </Button>
        )}
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.runs.length > 0 && (
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          {gt("Saved runs")}
          <WorkflowSelect
            label={gt("Saved runs")}
            value={state.selectedId ?? ""}
            onChange={props.controller.select}
            options={state.runs.map((saved) => ({
              value: saved.id,
              label: `${saved.input.prompt.slice(0, 70)} · ${statusCopy[saved.status]}`,
            }))}
          />
        </div>
      )}
      {run && (
        <div className="flex min-w-0 flex-col gap-3" aria-live="polite">
          <p className="text-sm font-medium">
            {statusCopy[run.status]}
            {!state.connected && ` · ${gt("Updates disconnected. Refresh to reconnect.")}`}
          </p>
          {run.error && (
            <p role="alert" className="text-sm text-destructive">
              {run.error}
            </p>
          )}
          {run.stages.map((stage) => (
            <article key={stage.id} className="min-w-0 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-medium">
                  {stage.role === "member"
                    ? `${gt("Member")} ${stage.id.split("-")[1]}`
                    : stage.role === "synthesis"
                      ? gt("Synthesis")
                      : roleLabels[["main", "coder", "evaluator"].indexOf(stage.role)]}
                </span>
                <span>
                  {statusCopy[stage.status]} · {stage.seat.model}
                </span>
              </div>
              {stage.error && <p className="mt-2 text-sm text-destructive">{stage.error}</p>}
              {stage.result && (
                <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words font-sans text-sm">
                  {stage.result}
                </pre>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {stage.threadId && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => props.onOpenThread(stage.threadId!)}
                  >
                    {gt("Open thread")}
                  </Button>
                )}
                {!running &&
                  (stage.status === "failed" ||
                    (run.status === "needs_changes" && stage.role === "coder")) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!props.canOperate || state.busy}
                      onClick={() => void props.controller.retry(run.id, stage.id)}
                    >
                      {gt("Retry stage")}
                    </Button>
                  )}
              </div>
              {stage.history.length > 0 && (
                <details className="mt-2 text-sm">
                  <summary>{gt("Earlier attempts")}</summary>
                  {stage.history.map((attempt) => (
                    <pre
                      key={attempt.attempt}
                      className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words font-sans"
                    >
                      {attempt.attempt} · {statusCopy[attempt.status]}
                      {"\n"}
                      {attempt.result ?? attempt.error}
                    </pre>
                  ))}
                </details>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
