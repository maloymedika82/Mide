import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { AuthOrchestrationReadScope, AuthOrchestrationOperateScope } from "@t3tools/contracts";
import { ORCHESTRATION_WORKFLOW_METHODS as methods } from "@t3tools/contracts/orchestrationWorkflow";
import * as WorkflowService from "./WorkflowService.ts";
import * as WorkflowStore from "./WorkflowStore.ts";
import * as ThreadWorkflowDriver from "./ThreadWorkflowDriver.ts";

export const requiredScopes = {
  [methods.start]: AuthOrchestrationOperateScope,
  [methods.get]: AuthOrchestrationReadScope,
  [methods.list]: AuthOrchestrationReadScope,
  [methods.cancel]: AuthOrchestrationOperateScope,
  [methods.retry]: AuthOrchestrationOperateScope,
  [methods.watch]: AuthOrchestrationReadScope,
} as const;

export const makeHandlers = Effect.gen(function* () {
  const service = yield* WorkflowService.WorkflowService;
  return {
    [methods.start]: service.start,
    [methods.get]: (input: { readonly id: string }) => service.get(input.id),
    [methods.list]: (input: { readonly projectId: string }) => service.list(input.projectId),
    [methods.cancel]: (input: { readonly id: string }) => service.cancel(input.id),
    [methods.retry]: service.retry,
    [methods.watch]: (input: { readonly id: string }) => service.watch(input.id),
  };
});

export const layer = WorkflowService.layer.pipe(
  Layer.provide(WorkflowStore.layer),
  Layer.provide(ThreadWorkflowDriver.layer),
);
