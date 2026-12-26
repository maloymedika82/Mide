import { CommandId, MessageId, RunId } from "@t3tools/contracts";
import { subagentResultForRun } from "@t3tools/provider-core/server/subagentProjection";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { OrchestrationWorkflowError } from "@t3tools/contracts/orchestrationWorkflow";
import { WorkflowDriver } from "./WorkflowDriver.ts";
import * as ThreadLaunch from "../orchestration-v2/ThreadLaunchService.ts";
import * as ThreadManagement from "../orchestration-v2/ThreadManagementService.ts";
import * as ProjectService from "../project/ProjectService.ts";
import * as ProviderRegistry from "../provider/ProviderRegistry.ts";

const evaluationOutputSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    verdict: { type: "string", enum: ["pass", "changes_requested"] },
    summary: { type: "string", minLength: 1, maxLength: 48_000 },
  },
  required: ["verdict", "summary"],
} satisfies Record<string, Schema.Json>;

const make = Effect.gen(function* () {
  const launches = yield* ThreadLaunch.ThreadLaunchService;
  const threads = yield* ThreadManagement.ThreadManagementService;
  const projects = yield* ProjectService.ProjectService;
  const providers = yield* ProviderRegistry.ProviderRegistry;
  const providerFailure = () => new OrchestrationWorkflowError({ code: "provider" });

  const awaitTurn: WorkflowDriver["Service"]["await"] = Effect.fn(
    "OrchestrationWorkflowDriver.await",
  )(function* (projectId, turn) {
    // waitForThread waits on committed thread events; the bounded slice only renews that wait.
    while (true) {
      const waited = yield* threads
        .waitForThread({
          projectId,
          threadId: turn.threadId,
          runId: RunId.make(turn.providerRunId),
          timeoutMs: 600_000,
          untilDelegatedWorkSettled: true,
        })
        .pipe(Effect.mapError(providerFailure));
      if (waited.timedOut) continue;
      const resultRun = waited.resultRun ?? waited.run;
      if (resultRun === null) return yield* providerFailure();
      if (resultRun.status !== "completed")
        return {
          status: resultRun.status === "failed" ? ("failed" as const) : ("cancelled" as const),
          text: "",
        };
      const records = yield* threads
        .getThreadRecords(turn.threadId, ["messages", "turnItems", "providerTurns"])
        .pipe(Effect.mapError(providerFailure));
      return {
        status: "completed" as const,
        text: subagentResultForRun(records, resultRun).text,
        ...(resultRun.output === undefined ? {} : { output: resultRun.output.value }),
      };
    }
  });

  return WorkflowDriver.of({
    validate: Effect.fn("OrchestrationWorkflowDriver.validate")(function* (input) {
      const project = yield* projects
        .getById(input.projectId)
        .pipe(Effect.mapError(providerFailure));
      if (Option.isNone(project))
        return yield* new OrchestrationWorkflowError({ code: "not_found" });
      if (input.sourceThreadId !== undefined) {
        const source = yield* threads
          .getThreadShell(input.sourceThreadId)
          .pipe(Effect.mapError(providerFailure));
        if (source === null || source.deletedAt !== null || source.projectId !== input.projectId) {
          return yield* new OrchestrationWorkflowError({ code: "invalid" });
        }
      }
      const catalog = yield* providers.getProviders;
      for (const seat of [...input.seats, ...(input.synthesis ? [input.synthesis] : [])]) {
        const provider = catalog.find((candidate) => candidate.instanceId === seat.instanceId);
        if (
          provider === undefined ||
          seat.model === "Default" ||
          seat.model.trim() === "" ||
          !(yield* threads.isProviderInstanceEnabledForProject({
            projectId: input.projectId,
            instanceId: seat.instanceId,
          }))
        ) {
          return yield* new OrchestrationWorkflowError({ code: "invalid" });
        }
      }
    }),
    start: Effect.fn("OrchestrationWorkflowDriver.start")(function* (run, stage, prompt) {
      if (stage.threadId === null)
        return yield* new OrchestrationWorkflowError({ code: "invalid" });
      const threadId = stage.threadId;
      const messageId = MessageId.make(`${threadId}:message`);
      const shell = yield* threads.getThreadShell(threadId).pipe(Effect.mapError(providerFailure));
      if (shell !== null) {
        const records = yield* threads
          .getThreadRecords(threadId, ["runs"])
          .pipe(Effect.mapError(providerFailure));
        const accepted = records.runs.find((candidate) => candidate.userMessageId === messageId);
        if (accepted) return { threadId, providerRunId: accepted.id };
      }
      const source =
        run.input.sourceThreadId === undefined
          ? null
          : yield* threads
              .getThreadShell(run.input.sourceThreadId)
              .pipe(Effect.mapError(providerFailure));
      if (
        run.input.sourceThreadId !== undefined &&
        (source === null || source.deletedAt !== null || source.projectId !== run.input.projectId)
      ) {
        return yield* new OrchestrationWorkflowError({ code: "invalid" });
      }
      const launched = yield* launches
        .launch({
          commandId: CommandId.make(`${threadId}:launch`),
          threadId,
          reuseExistingThread: true,
          projectId: run.input.projectId,
          title: `${run.input.mode}: ${stage.id}`,
          titleRenamed: true,
          modelSelection: stage.seat,
          runtimeMode: "approval-required",
          interactionMode: "default",
          workspaceStrategy: source?.worktreePath
            ? { type: "existing_worktree", worktreePath: source.worktreePath }
            : { type: "root" },
          initialMessage: {
            messageId,
            text: prompt,
            attachments: [],
            ...(stage.role === "evaluator" ? { outputSchema: evaluationOutputSchema } : {}),
          },
          createdBy: "user",
          creationSource: "web",
        })
        .pipe(Effect.mapError(providerFailure));
      const accepted = launched.projection.runs.find(
        (candidate) => candidate.userMessageId === messageId,
      );
      if (!accepted) return yield* providerFailure();
      return { threadId, providerRunId: accepted.id };
    }),
    await: awaitTurn,
    stop: Effect.fn("OrchestrationWorkflowDriver.stop")(
      function* (projectId, threadId, providerRunId) {
        const shell = yield* threads
          .getThreadShell(threadId)
          .pipe(Effect.mapError(providerFailure));
        if (shell === null) return;
        const records = yield* threads
          .getThreadRecords(threadId, ["runs"])
          .pipe(Effect.mapError(providerFailure));
        const target =
          providerRunId === null
            ? records.runs.find((candidate) => candidate.userMessageId === `${threadId}:message`)
            : records.runs.find((candidate) => candidate.id === providerRunId);
        if (target === undefined) return;
        yield* threads
          .interruptThread({
            projectId,
            threadId,
            runId: target.id,
            commandId: CommandId.make(`${threadId}:stop:${target.id}`),
            reason: "Orchestration cancelled",
          })
          .pipe(Effect.mapError(providerFailure));
        yield* awaitTurn(projectId, { threadId, providerRunId: target.id });
      },
    ),
  });
});

export const layer = Layer.effect(WorkflowDriver, make);
