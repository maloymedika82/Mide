import * as Schema from "effect/Schema";
import * as Rpc from "effect/rpc/Rpc";
import * as RpcGroup from "effect/rpc/RpcGroup";
import { ProjectId, ThreadId, TrimmedNonEmptyString } from "./baseSchemas.ts";
import { ModelSelection } from "./modelSelection.ts";

export const OrchestrationWorkflowStart = Schema.Struct({
  requestId: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,100}$/)),
  projectId: ProjectId,
  sourceThreadId: Schema.optional(ThreadId),
  prompt: TrimmedNonEmptyString.check(Schema.isMaxLength(24_000)),
  mode: Schema.Literals(["orchestration", "council"]),
  seats: Schema.Array(ModelSelection).check(Schema.isMinLength(2), Schema.isMaxLength(6)),
  synthesis: Schema.optional(ModelSelection),
});
export type OrchestrationWorkflowStart = typeof OrchestrationWorkflowStart.Type;

export const OrchestrationWorkflowStatus = Schema.Literals([
  "running",
  "cancelling",
  "completed",
  "needs_changes",
  "partial",
  "failed",
  "cancelled",
]);
export const OrchestrationWorkflowStageStatus = Schema.Literals([
  "pending",
  "starting",
  "running",
  "completed",
  "failed",
  "cancelled",
  "skipped",
]);
export const OrchestrationWorkflowAttempt = Schema.Struct({
  attempt: Schema.Number,
  threadId: Schema.NullOr(ThreadId),
  providerRunId: Schema.NullOr(Schema.String),
  status: OrchestrationWorkflowStageStatus,
  result: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
  verdict: Schema.NullOr(Schema.Literals(["pass", "changes_requested"])),
});
export const OrchestrationWorkflowStage = Schema.Struct({
  ...OrchestrationWorkflowAttempt.fields,
  id: Schema.String,
  role: Schema.Literals(["main", "coder", "evaluator", "member", "synthesis"]),
  seat: ModelSelection,
  history: Schema.Array(OrchestrationWorkflowAttempt),
});
export type OrchestrationWorkflowStage = typeof OrchestrationWorkflowStage.Type;

export const OrchestrationWorkflowRun = Schema.Struct({
  id: Schema.String,
  revision: Schema.Number,
  input: OrchestrationWorkflowStart,
  status: OrchestrationWorkflowStatus,
  stages: Schema.Array(OrchestrationWorkflowStage),
  createdAt: Schema.String,
  updatedAt: Schema.String,
  error: Schema.NullOr(Schema.String),
});
export type OrchestrationWorkflowRun = typeof OrchestrationWorkflowRun.Type;

export const OrchestrationWorkflowSummary = Schema.Struct({
  id: Schema.String,
  revision: Schema.Number,
  input: Schema.Struct({
    projectId: ProjectId,
    prompt: Schema.String,
    mode: Schema.Literals(["orchestration", "council"]),
  }),
  status: OrchestrationWorkflowStatus,
  createdAt: Schema.String,
  updatedAt: Schema.String,
});
export type OrchestrationWorkflowSummary = typeof OrchestrationWorkflowSummary.Type;

export const OrchestrationWorkflowEvaluation = Schema.Struct({
  verdict: Schema.Literals(["pass", "changes_requested"]),
  summary: TrimmedNonEmptyString.check(Schema.isMaxLength(48_000)),
});

export class OrchestrationWorkflowError extends Schema.TaggedError<OrchestrationWorkflowError>()(
  "OrchestrationWorkflowError",
  {
    code: Schema.Literals(["invalid", "not_found", "conflict", "storage", "provider", "busy"]),
  },
) {
  override get message(): string {
    switch (this.code) {
      case "invalid":
        return "The workflow request or model selection is invalid.";
      case "not_found":
        return "The workflow or its project was not found.";
      case "conflict":
        return "The workflow changed or the request ID was already used.";
      case "storage":
        return "The workflow state could not be saved or read.";
      case "provider":
        return "The model stage failed. Open its thread for details.";
      case "busy":
        return "The workflow is still running. Stop it before retrying.";
    }
  }
}

export const ORCHESTRATION_WORKFLOW_METHODS = {
  start: "orchestrationWorkflow.start",
  get: "orchestrationWorkflow.get",
  list: "orchestrationWorkflow.list",
  cancel: "orchestrationWorkflow.cancel",
  retry: "orchestrationWorkflow.retry",
  watch: "orchestrationWorkflow.watch",
} as const;

export const OrchestrationWorkflowRunInput = Schema.Struct({ id: Schema.String });
export const OrchestrationWorkflowRetryInput = Schema.Struct({
  id: Schema.String,
  stageId: Schema.String,
  revision: Schema.Number,
});

export const OrchestrationWorkflowRpcGroup = RpcGroup.make(
  Rpc.make(ORCHESTRATION_WORKFLOW_METHODS.start, {
    payload: OrchestrationWorkflowStart,
    success: OrchestrationWorkflowRun,
    error: OrchestrationWorkflowError,
  }),
  Rpc.make(ORCHESTRATION_WORKFLOW_METHODS.get, {
    payload: OrchestrationWorkflowRunInput,
    success: OrchestrationWorkflowRun,
    error: OrchestrationWorkflowError,
  }),
  Rpc.make(ORCHESTRATION_WORKFLOW_METHODS.list, {
    payload: Schema.Struct({ projectId: ProjectId }),
    success: Schema.Array(OrchestrationWorkflowSummary),
    error: OrchestrationWorkflowError,
  }),
  Rpc.make(ORCHESTRATION_WORKFLOW_METHODS.cancel, {
    payload: OrchestrationWorkflowRunInput,
    success: OrchestrationWorkflowRun,
    error: OrchestrationWorkflowError,
  }),
  Rpc.make(ORCHESTRATION_WORKFLOW_METHODS.retry, {
    payload: OrchestrationWorkflowRetryInput,
    success: OrchestrationWorkflowRun,
    error: OrchestrationWorkflowError,
  }),
  Rpc.make(ORCHESTRATION_WORKFLOW_METHODS.watch, {
    payload: OrchestrationWorkflowRunInput,
    success: OrchestrationWorkflowRun,
    error: OrchestrationWorkflowError,
    stream: true,
  }),
);
