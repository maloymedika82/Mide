import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import type { EnvironmentId } from "@t3tools/contracts";
import {
  ORCHESTRATION_WORKFLOW_METHODS as methods,
  OrchestrationWorkflowRpcGroup,
} from "@t3tools/contracts/orchestrationWorkflow";
import type { WorkflowTransport } from "../controller";
import { requestExperimentalFeatureRpc } from "../../product/FeatureRpc";

export function workflowTransportForEnvironment(environmentId: EnvironmentId): WorkflowTransport {
  return {
    start: (input) =>
      requestExperimentalFeatureRpc(
        environmentId,
        OrchestrationWorkflowRpcGroup,
        (client) => client[methods.start](input),
        { method: methods.start, input },
      ),
    list: (projectId) =>
      requestExperimentalFeatureRpc(environmentId, OrchestrationWorkflowRpcGroup, (client) =>
        client[methods.list]({ projectId }),
      ),
    cancel: (id) =>
      requestExperimentalFeatureRpc(
        environmentId,
        OrchestrationWorkflowRpcGroup,
        (client) => client[methods.cancel]({ id }),
        { method: methods.cancel, input: { id } },
      ),
    retry: (input) =>
      requestExperimentalFeatureRpc(
        environmentId,
        OrchestrationWorkflowRpcGroup,
        (client) => client[methods.retry](input),
        { method: methods.retry, input },
      ),
    watch: (id, receive, failed) => {
      const abort = new AbortController();
      void requestExperimentalFeatureRpc(environmentId, OrchestrationWorkflowRpcGroup, (client) =>
        client[methods.watch]({ id }).pipe(
          Stream.runForEach((value) => Effect.sync(() => receive(value))),
          Effect.raceFirst(waitForAbort(abort.signal)),
        ),
      ).catch((error: unknown) => {
        if (!abort.signal.aborted) failed(error);
      });
      return () => abort.abort();
    },
  };
}

const waitForAbort = Effect.fn("OrchestrationWorkflowClient.waitForAbort")((signal: AbortSignal) =>
  Effect.callback<never>((resume) => {
    if (signal.aborted) {
      resume(Effect.interrupt);
      return;
    }
    const interrupted = () => resume(Effect.interrupt);
    signal.addEventListener("abort", interrupted, { once: true });
    return Effect.sync(() => signal.removeEventListener("abort", interrupted));
  }),
);
