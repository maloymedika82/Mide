import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import {
  ProjectId,
  ProviderInstanceId,
  RpcScopeAuthorization,
  AuthOrchestrationReadScope,
  AuthOrchestrationOperateScope,
} from "@t3tools/contracts";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Deferred from "effect/Deferred";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Queue from "effect/Queue";
import * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import * as RpcTest from "effect/rpc/RpcTest";
import {
  OrchestrationWorkflowError,
  OrchestrationWorkflowRpcGroup,
  ORCHESTRATION_WORKFLOW_METHODS as methods,
  type OrchestrationWorkflowRun,
  type OrchestrationWorkflowStage,
  type OrchestrationWorkflowStart,
} from "@t3tools/contracts/orchestrationWorkflow";
import { WorkflowDriver, type StageResult } from "./WorkflowDriver.ts";
import * as WorkflowService from "./WorkflowService.ts";
import * as WorkflowStore from "./WorkflowStore.ts";
import { makeHandlers, requiredScopes } from "./handlers.ts";
import * as RpcAuthorization from "../auth/RpcAuthorization.ts";

const request = (
  id: string,
  mode: "orchestration" | "council" = "orchestration",
): OrchestrationWorkflowStart => ({
  requestId: id,
  projectId: ProjectId.make("project"),
  prompt: "Implement the requested change",
  mode,
  seats: ["planner-model", "coder-model", "critic-model"].map((model) => ({
    instanceId: ProviderInstanceId.make(`instance-${model}`),
    model,
  })),
});
const terminal = (run: OrchestrationWorkflowRun) => !["running", "cancelling"].includes(run.status);
const observed = (
  service: WorkflowService.WorkflowService["Service"],
  id: string,
  condition = terminal,
) =>
  service.watch(id).pipe(Stream.filter(condition), Stream.runHead, Effect.map(Option.getOrThrow));

const harness = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "orchestration-workflow-" });
  const database = NodeSqliteClient.layer({ filename: path.join(directory, "test.sqlite") });
  const starts: Array<{ stage: OrchestrationWorkflowStage; prompt: string }> = [];
  const turns = new Map<string, OrchestrationWorkflowStage>();
  const entered = yield* Queue.unbounded<string>();
  const held = new Map<string, Deferred.Deferred<StageResult>>();
  const failures = new Set<string>();
  let verdict = "pass";
  let malformedEvaluation = false;
  const driver = WorkflowDriver.of({
    validate: () => Effect.void,
    start: (run, stage, prompt) =>
      Effect.gen(function* () {
        starts.push({ stage, prompt });
        turns.set(stage.threadId!, stage);
        yield* Queue.offer(entered, stage.id);
        return { threadId: stage.threadId!, providerRunId: `${stage.threadId}:provider-run` };
      }),
    await: (_project, turn) =>
      Effect.gen(function* () {
        const stage = turns.get(turn.threadId)!;
        const hold = held.get(stage.id);
        if (hold) return yield* Deferred.await(hold);
        if (failures.has(stage.id))
          return yield* new OrchestrationWorkflowError({ code: "provider" });
        return {
          status: "completed" as const,
          text: `result for ${stage.id}`,
          ...(stage.role === "evaluator"
            ? { output: malformedEvaluation ? {} : { verdict, summary: "Checked the change" } }
            : {}),
        };
      }),
    stop: (_project, thread) =>
      Effect.gen(function* () {
        const stage = turns.get(thread);
        const hold = stage && held.get(stage.id);
        if (hold) yield* Deferred.succeed(hold, { status: "cancelled", text: "" });
      }),
  });
  const serviceLayer = WorkflowService.layer.pipe(
    Layer.provide(WorkflowStore.layer),
    Layer.provide(database),
    Layer.provide(Layer.succeed(WorkflowDriver, driver)),
  );
  return {
    starts,
    entered,
    held,
    failures,
    database,
    serviceLayer,
    verdict: (value: string) => {
      verdict = value;
    },
    malformed: () => {
      malformedEvaluation = true;
    },
  };
});

it.effect("executes selected real seat identities in order and hands results to later stages", () =>
  Effect.gen(function* () {
    const h = yield* harness;
    yield* Effect.gen(function* () {
      const service = yield* WorkflowService.WorkflowService;
      const initial = yield* service.start(request("ordered"));
      const ended = yield* observed(service, initial.id);
      assert.strictEqual(ended.status, "completed");
      assert.deepStrictEqual(
        h.starts.map((call) => call.stage.seat.model),
        ["planner-model", "coder-model", "critic-model"],
      );
      assert.include(h.starts[1]!.prompt, "result for main");
      assert.include(h.starts[2]!.prompt, "result for coder");
      assert.strictEqual(ended.stages[2]!.verdict, "pass");
      assert.strictEqual((yield* service.start(request("ordered"))).id, ended.id);
      assert.lengthOf(h.starts, 3);
    }).pipe(Effect.provide(h.serviceLayer));
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "keeps completed stages, requires explicit retry, and never accepts missing evaluator output",
  () =>
    Effect.gen(function* () {
      const h = yield* harness;
      h.failures.add("coder");
      yield* Effect.gen(function* () {
        const service = yield* WorkflowService.WorkflowService;
        const initial = yield* service.start(request("retry"));
        const failed = yield* observed(service, initial.id);
        assert.strictEqual(failed.status, "failed");
        assert.strictEqual(failed.stages[0]!.result, "result for main");
        assert.lengthOf(h.starts, 2);
        h.failures.clear();
        h.malformed();
        yield* service.retry({ id: failed.id, stageId: "coder", revision: failed.revision });
        const checked = yield* observed(service, failed.id);
        assert.strictEqual(checked.status, "failed");
        assert.strictEqual(checked.stages[2]!.status, "failed");
        assert.deepStrictEqual(
          h.starts.map((call) => call.stage.id),
          ["main", "coder", "coder", "evaluator"],
        );
        assert.lengthOf(checked.stages[1]!.history, 1);
      }).pipe(Effect.provide(h.serviceLayer));
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect("reports evaluator objections as needs_changes", () =>
  Effect.gen(function* () {
    const h = yield* harness;
    h.verdict("changes_requested");
    yield* Effect.gen(function* () {
      const service = yield* WorkflowService.WorkflowService;
      const initial = yield* service.start(request("objections"));
      assert.strictEqual((yield* observed(service, initial.id)).status, "needs_changes");
    }).pipe(Effect.provide(h.serviceLayer));
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "bounds council concurrency, keeps successes and synthesizes after independent responses",
  () =>
    Effect.gen(function* () {
      const h = yield* harness;
      h.held.set("member-1", yield* Deferred.make<StageResult>());
      h.held.set("member-2", yield* Deferred.make<StageResult>());
      h.failures.add("member-3");
      yield* Effect.gen(function* () {
        const service = yield* WorkflowService.WorkflowService;
        const initial = yield* service.start({
          ...request("council", "council"),
          synthesis: request("x").seats[0]!,
        });
        yield* Queue.take(h.entered);
        yield* Queue.take(h.entered);
        assert.lengthOf(h.starts, 2);
        assert.notInclude(h.starts[0]!.prompt, "result for");
        yield* Deferred.succeed(h.held.get("member-1")!, {
          status: "completed",
          text: "first independent answer",
        });
        yield* Deferred.succeed(h.held.get("member-2")!, {
          status: "completed",
          text: "second independent answer",
        });
        const ended = yield* observed(service, initial.id);
        assert.strictEqual(ended.status, "partial");
        assert.strictEqual(ended.stages[0]!.result, "first independent answer");
        assert.include(h.starts[3]!.prompt, "No successful response.");
        assert.include(h.starts[3]!.prompt, "first independent answer");
      }).pipe(Effect.provide(h.serviceLayer));
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect("cancels an active turn and never launches downstream work", () =>
  Effect.gen(function* () {
    const h = yield* harness;
    h.held.set("main", yield* Deferred.make<StageResult>());
    yield* Effect.gen(function* () {
      const service = yield* WorkflowService.WorkflowService;
      const initial = yield* service.start(request("cancel"));
      yield* observed(service, initial.id, (run) => run.stages[0]!.status === "running");
      yield* service.cancel(initial.id);
      const ended = yield* observed(service, initial.id);
      assert.strictEqual(ended.status, "cancelled");
      assert.lengthOf(h.starts, 1);
      assert.strictEqual(ended.stages[1]!.status, "cancelled");
    }).pipe(Effect.provide(h.serviceLayer));
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect("recovers persisted running stages after restart without another launch", () =>
  Effect.gen(function* () {
    const h = yield* harness;
    h.held.set("main", yield* Deferred.make<StageResult>());
    const firstScope = yield* Scope.make();
    const first = yield* Layer.buildWithScope(h.serviceLayer, firstScope);
    const service = Context.get(first, WorkflowService.WorkflowService);
    const initial = yield* service.start(request("restart"));
    yield* observed(service, initial.id, (run) => run.stages[0]!.status === "running");
    yield* Scope.close(firstScope, Exit.void);
    yield* Effect.gen(function* () {
      const restarted = yield* WorkflowService.WorkflowService;
      yield* Deferred.succeed(h.held.get("main")!, {
        status: "completed",
        text: "recovered planner answer",
      });
      const ended = yield* observed(restarted, initial.id);
      assert.strictEqual(ended.status, "completed");
      assert.strictEqual(h.starts.filter((call) => call.stage.role === "main").length, 1);
      assert.include(h.starts[1]!.prompt, "recovered planner answer");
    }).pipe(Effect.provide(h.serviceLayer));
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "serves typed RPCs over the application RPC transport with real authorization and persisted replies",
  () =>
    Effect.gen(function* () {
      const h = yield* harness;
      yield* Effect.gen(function* () {
        const service = yield* WorkflowService.WorkflowService;
        const group = OrchestrationWorkflowRpcGroup.middleware(RpcScopeAuthorization);
        const client = yield* RpcTest.makeClient(group).pipe(
          Effect.provide(
            Layer.mergeAll(
              group
                .toLayer(makeHandlers)
                .pipe(Layer.provide(Layer.succeed(WorkflowService.WorkflowService, service))),
              RpcAuthorization.layer(
                [AuthOrchestrationReadScope, AuthOrchestrationOperateScope],
                new Map(Object.entries(requiredScopes)),
              ),
            ),
          ),
        );
        const run = yield* client[methods.start](request("rpc"));
        const reply = yield* client[methods.watch]({ id: run.id }).pipe(
          Stream.filter(terminal),
          Stream.runHead,
          Effect.map(Option.getOrThrow),
        );
        assert.strictEqual(reply.status, "completed");
        assert.strictEqual(
          (yield* client[methods.get]({ id: run.id })).stages[1]!.result,
          "result for coder",
        );
        const summaries = yield* client[methods.list]({ projectId: run.input.projectId });
        assert.strictEqual(summaries[0]!.id, run.id);
        assert.isFalse("stages" in summaries[0]!);
        const denied = yield* RpcTest.makeClient(group).pipe(
          Effect.provide(
            Layer.mergeAll(
              group
                .toLayer(makeHandlers)
                .pipe(Layer.provide(Layer.succeed(WorkflowService.WorkflowService, service))),
              RpcAuthorization.layer(
                [AuthOrchestrationReadScope],
                new Map(Object.entries(requiredScopes)),
              ),
            ),
          ),
        );
        const refusal = yield* denied[methods.start](request("denied")).pipe(Effect.flip);
        assert.strictEqual(refusal._tag, "EnvironmentAuthorizationError");
        assert.lengthOf(h.starts, 3);
      }).pipe(Effect.provide(h.serviceLayer));
    }).pipe(Effect.provide(NodeServices.layer)),
);
