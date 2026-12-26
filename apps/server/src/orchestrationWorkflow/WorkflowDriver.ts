import type { ProjectId, ThreadId } from "@t3tools/contracts";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import {
  OrchestrationWorkflowEvaluation,
  type OrchestrationWorkflowError,
  type OrchestrationWorkflowRun,
  type OrchestrationWorkflowStage,
  type OrchestrationWorkflowStart,
} from "@t3tools/contracts/orchestrationWorkflow";

export interface StageTurn {
  readonly threadId: ThreadId;
  readonly providerRunId: string;
}
export interface StageResult {
  readonly status: "completed" | "failed" | "cancelled";
  readonly text: string;
  readonly output?: Schema.Json;
}

export class WorkflowDriver extends Context.Service<
  WorkflowDriver,
  {
    readonly validate: (
      input: OrchestrationWorkflowStart,
    ) => Effect.Effect<void, OrchestrationWorkflowError>;
    readonly start: (
      run: OrchestrationWorkflowRun,
      stage: OrchestrationWorkflowStage,
      prompt: string,
    ) => Effect.Effect<StageTurn, OrchestrationWorkflowError>;
    readonly await: (
      projectId: ProjectId,
      turn: StageTurn,
    ) => Effect.Effect<StageResult, OrchestrationWorkflowError>;
    readonly stop: (
      projectId: ProjectId,
      threadId: ThreadId,
      providerRunId: string | null,
    ) => Effect.Effect<void, OrchestrationWorkflowError>;
  }
>()("t3/orchestrationWorkflow/WorkflowDriver") {}

export const decodeEvaluation = Schema.decodeUnknownEffect(OrchestrationWorkflowEvaluation);
