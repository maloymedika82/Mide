import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import {
  OrchestrationWorkflowError,
  OrchestrationWorkflowRun,
  OrchestrationWorkflowSummary,
} from "@t3tools/contracts/orchestrationWorkflow";

export class WorkflowStore extends Context.Service<
  WorkflowStore,
  {
    readonly get: (
      id: string,
    ) => Effect.Effect<OrchestrationWorkflowRun | null, OrchestrationWorkflowError>;
    readonly list: (
      projectId: string,
    ) => Effect.Effect<ReadonlyArray<OrchestrationWorkflowSummary>, OrchestrationWorkflowError>;
    readonly unfinished: Effect.Effect<
      ReadonlyArray<OrchestrationWorkflowRun>,
      OrchestrationWorkflowError
    >;
    readonly save: (
      run: OrchestrationWorkflowRun,
      previousRevision: number | null,
    ) => Effect.Effect<void, OrchestrationWorkflowError>;
  }
>()("t3/orchestrationWorkflow/WorkflowStore") {}

const decodeSummary = Schema.decodeUnknownEffect(
  Schema.fromJsonString(OrchestrationWorkflowSummary),
);
const encodeRun = Schema.encodeEffect(Schema.fromJsonString(OrchestrationWorkflowRun));
const decodeRun = Schema.decodeUnknownEffect(Schema.fromJsonString(OrchestrationWorkflowRun));

// The feature owns its table, so enabling it requires no edits to the upstream migration registry.
export const initialize = Effect.fn("OrchestrationWorkflowStore.initialize")(
  function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`CREATE TABLE IF NOT EXISTS upcomputer_orchestration_workflows (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL, status TEXT NOT NULL,
    revision INTEGER NOT NULL, updated_at TEXT NOT NULL, state_json TEXT NOT NULL
  )`;
    yield* sql`CREATE INDEX IF NOT EXISTS upcomputer_orchestration_workflows_project
    ON upcomputer_orchestration_workflows(project_id, updated_at DESC)`;
  },
  Effect.mapError(() => new OrchestrationWorkflowError({ code: "storage" })),
);

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* initialize();
  const read = (rows: ReadonlyArray<{ readonly state_json: string }>) =>
    Effect.forEach(rows, (row) => decodeRun(row.state_json)).pipe(
      Effect.mapError(() => new OrchestrationWorkflowError({ code: "storage" })),
    );
  const stored = <A, E>(effect: Effect.Effect<A, E>) =>
    effect.pipe(Effect.mapError(() => new OrchestrationWorkflowError({ code: "storage" })));
  return WorkflowStore.of({
    get: Effect.fn("OrchestrationWorkflowStore.get")(function* (id) {
      const rows = yield* stored(sql<{ state_json: string }>`
        SELECT state_json FROM upcomputer_orchestration_workflows WHERE id = ${id}`);
      return (yield* read(rows))[0] ?? null;
    }),
    list: Effect.fn("OrchestrationWorkflowStore.list")(function* (projectId) {
      const rows = yield* stored(sql<{ state_json: string }>`SELECT json_object(
        'id', id, 'revision', revision, 'status', status,
        'createdAt', json_extract(state_json, '$.createdAt'), 'updatedAt', updated_at,
        'input', json_object('projectId', project_id, 'mode', json_extract(state_json, '$.input.mode'),
          'prompt', substr(json_extract(state_json, '$.input.prompt'), 1, 160))
        ) AS state_json FROM upcomputer_orchestration_workflows
        WHERE project_id = ${projectId} ORDER BY updated_at DESC LIMIT 50`);
      return yield* Effect.forEach(rows, (row) => decodeSummary(row.state_json)).pipe(
        Effect.mapError(() => new OrchestrationWorkflowError({ code: "storage" })),
      );
    }),
    unfinished: stored(sql<{ state_json: string }>`
      SELECT state_json FROM upcomputer_orchestration_workflows WHERE status IN ('running', 'cancelling')
    `).pipe(Effect.flatMap(read)),
    save: Effect.fn("OrchestrationWorkflowStore.save")(function* (run, previousRevision) {
      const state = yield* stored(encodeRun(run));
      if (previousRevision === null) {
        yield* stored(sql`INSERT INTO upcomputer_orchestration_workflows
          (id, project_id, status, revision, updated_at, state_json)
          VALUES (${run.id}, ${run.input.projectId}, ${run.status}, ${run.revision}, ${run.updatedAt}, ${state})`);
        return;
      }
      const changed = yield* stored(sql<{ id: string }>`UPDATE upcomputer_orchestration_workflows
        SET status = ${run.status}, revision = ${run.revision}, updated_at = ${run.updatedAt}, state_json = ${state}
        WHERE id = ${run.id} AND revision = ${previousRevision} RETURNING id`);
      if (changed.length === 0) return yield* new OrchestrationWorkflowError({ code: "conflict" });
    }),
  });
});

export const layer = Layer.effect(WorkflowStore, make);
