import { assert, it } from "@effect/vitest";
import {
  MessageId,
  OrchestrationV2ConversationMessage,
  OrchestrationV2Run,
  OrchestrationV2ThreadShell,
  OrchestrationV2TurnItem,
  Project,
  ProjectId,
  ProviderInstanceId,
  RunId,
  RunAttemptId,
  ServerProvider,
  ThreadId,
  TurnItemId,
  type ModelSelection,
} from "@t3tools/contracts";
import type { OrchestrationWorkflowRun } from "@t3tools/contracts/orchestrationWorkflow";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import type { ProjectionRecordField } from "../orchestration-v2/ProjectionStore.ts";
import * as ThreadLaunch from "../orchestration-v2/ThreadLaunchService.ts";
import * as ThreadManagement from "../orchestration-v2/ThreadManagementService.ts";
import * as ProjectService from "../project/ProjectService.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";
import * as ThreadWorkflowDriver from "./ThreadWorkflowDriver.ts";
import { WorkflowDriver } from "./WorkflowDriver.ts";

const projectId = ProjectId.make("project-driver-test");
const threadId = ThreadId.make("thread-driver-test");
const providerRunId = RunId.make("provider-run-driver-test");
const userMessageId = MessageId.make(`${threadId}:message`);
const seat: ModelSelection = {
  instanceId: ProviderInstanceId.make("provider-driver-test"),
  model: "selected-model-from-picker",
};

function harness() {
  const launched: Array<ThreadLaunch.ThreadLaunchInput> = [];
  const interrupted: Array<ThreadManagement.ThreadManagementInterruptInput> = [];
  const waits: Array<ThreadManagement.ThreadManagementWaitInput> = [];
  let shellExists = false;
  const now = DateTime.makeUnsafe("2026-12-24T00:00:00.000Z");
  const providerRun = {
    id: providerRunId,
    threadId,
    userMessageId,
    status: "completed",
    activeAttemptId: RunAttemptId.make("attempt-driver-test"),
    output: { value: { verdict: "pass", summary: "Structured evaluator output" } },
    modelSelection: seat,
  } as unknown as OrchestrationV2Run;
  const assistantMessage = {
    id: MessageId.make("assistant-message-driver-test"),
    runId: providerRunId,
    role: "assistant",
    text: "Final assistant answer",
    createdAt: now,
    updatedAt: now,
  } as unknown as OrchestrationV2ConversationMessage;
  const assistantItem = {
    id: TurnItemId.make("assistant-item-driver-test"),
    runId: providerRunId,
    type: "assistant_message",
    text: "Final assistant answer",
    messageId: assistantMessage.id,
    ordinal: 1,
  } as unknown as OrchestrationV2TurnItem;
  const shell = {
    id: threadId,
    projectId,
    deletedAt: null,
    worktreePath: null,
  } as unknown as OrchestrationV2ThreadShell;

  const launches = {
    launch: (input: ThreadLaunch.ThreadLaunchInput) =>
      Effect.sync(() => {
        launched.push(input);
        shellExists = true;
        return {
          threadId,
          projection: { runs: [providerRun] },
          resumed: false,
        } as unknown as ThreadLaunch.ThreadLaunchResult;
      }),
  } as unknown as ThreadLaunch.ThreadLaunchService["Service"];
  const projects = {
    getById: () => Effect.succeedSome({ id: projectId } as unknown as Project),
  } as unknown as ProjectService.ProjectService["Service"];
  const providers = {
    getProviders: Effect.succeed([{ instanceId: seat.instanceId } as unknown as ServerProvider]),
  } as unknown as ProviderRegistry.ProviderRegistry["Service"];
  const threads = {
    isProviderInstanceEnabledForProject: () => Effect.succeed(true),
    getThreadShell: () => Effect.succeed(shellExists ? shell : null),
    getThreadRecords: (_threadId: ThreadId, fields: ReadonlyArray<ProjectionRecordField>) =>
      Effect.succeed(
        (fields.includes("runs")
          ? { runs: [providerRun] }
          : {
              messages: [assistantMessage],
              turnItems: [assistantItem],
              providerTurns: [],
            }) as never,
      ),
    waitForThread: (input: ThreadManagement.ThreadManagementWaitInput) =>
      Effect.sync(() => {
        waits.push(input);
        return {
          threadId,
          run: providerRun,
          resultRun: providerRun,
          timedOut: false,
        } as unknown as ThreadManagement.ThreadManagementWaitResult;
      }),
    interruptThread: (input: ThreadManagement.ThreadManagementInterruptInput) =>
      Effect.sync(() => {
        interrupted.push(input);
        return { type: "interrupt_requested", run: providerRun, dispatch: {} } as never;
      }),
  } as unknown as ThreadManagement.ThreadManagementService["Service"];

  const layer = ThreadWorkflowDriver.layer.pipe(
    Layer.provide(Layer.succeed(ThreadLaunch.ThreadLaunchService, launches)),
    Layer.provide(Layer.succeed(ProjectService.ProjectService, projects)),
    Layer.provide(Layer.succeed(ProviderRegistry.ProviderRegistry, providers)),
    Layer.provide(Layer.succeed(ThreadManagement.ThreadManagementService, threads)),
  );

  const input: OrchestrationWorkflowRun["input"] = {
    requestId: "driver-test",
    projectId,
    prompt: "Do the requested work",
    mode: "orchestration",
    seats: [
      seat,
      { ...seat, model: "second-selected-model" },
      { ...seat, model: "third-selected-model" },
    ],
  };
  const workflowRun = {
    id: "orchestration:driver-test",
    revision: 1,
    input,
    status: "running",
    stages: [
      {
        id: "evaluator",
        role: "evaluator",
        seat,
        status: "starting",
        attempt: 1,
        threadId,
        providerRunId: null,
        result: null,
        verdict: null,
        error: null,
        history: [],
      },
    ],
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
    error: null,
  } as unknown as OrchestrationWorkflowRun;

  return { launched, interrupted, waits, layer, workflowRun, stage: workflowRun.stages[0]! };
}

it.effect(
  "launches the selected model, waits for settlement, and reads the final assistant output",
  () =>
    Effect.gen(function* () {
      const h = harness();
      yield* Effect.gen(function* () {
        const driver = yield* WorkflowDriver;
        yield* driver.validate(h.workflowRun.input);
        const turn = yield* driver.start(h.workflowRun, h.stage, "Evaluate the coder result");
        assert.strictEqual(h.launched.length, 1);
        assert.deepStrictEqual(h.launched[0]?.modelSelection, seat);
        assert.strictEqual(h.launched[0]?.runtimeMode, "approval-required");
        assert.strictEqual(h.launched[0]?.workspaceStrategy.type, "root");
        assert.deepStrictEqual(h.launched[0]?.initialMessage?.outputSchema?.type, "object");
        assert.isDefined(h.launched[0]?.initialMessage?.outputSchema?.required);

        const replay = yield* driver.start(h.workflowRun, h.stage, "Evaluate the coder result");
        assert.deepStrictEqual(replay, turn);
        assert.lengthOf(h.launched, 1);

        const result = yield* driver.await(projectId, turn);
        assert.strictEqual(result.status, "completed");
        assert.strictEqual(result.text, "Final assistant answer");
        assert.deepStrictEqual(result.output, {
          verdict: "pass",
          summary: "Structured evaluator output",
        });
        assert.strictEqual(h.waits[0]?.runId, providerRunId);
        assert.strictEqual(h.waits[0]?.untilDelegatedWorkSettled, true);

        yield* driver.stop(projectId, threadId, turn.providerRunId);
        assert.strictEqual(h.interrupted[0]?.runId, providerRunId);
        assert.strictEqual(h.interrupted[0]?.threadId, threadId);
      }).pipe(Effect.provide(h.layer));
    }),
);
