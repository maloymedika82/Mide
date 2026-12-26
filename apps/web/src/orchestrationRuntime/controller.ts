import type {
  OrchestrationWorkflowRun,
  OrchestrationWorkflowStart,
  OrchestrationWorkflowSummary,
} from "@t3tools/contracts/orchestrationWorkflow";

export interface WorkflowTransport {
  readonly start: (input: OrchestrationWorkflowStart) => Promise<OrchestrationWorkflowRun>;
  readonly list: (
    projectId: OrchestrationWorkflowStart["projectId"],
  ) => Promise<ReadonlyArray<OrchestrationWorkflowSummary>>;
  readonly cancel: (id: string) => Promise<OrchestrationWorkflowRun>;
  readonly retry: (input: {
    readonly id: string;
    readonly stageId: string;
    readonly revision: number;
  }) => Promise<OrchestrationWorkflowRun>;
  readonly watch: (
    id: string,
    receive: (run: OrchestrationWorkflowRun) => void,
    failed: (error: unknown) => void,
  ) => () => void;
}

export interface WorkflowSnapshot {
  readonly runs: ReadonlyArray<OrchestrationWorkflowSummary>;
  readonly selectedRun: OrchestrationWorkflowRun | null;
  readonly selectedId: string | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly connected: boolean;
}

const errorText = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "The server request failed. Reconnect and refresh the run.";
const active = (run: OrchestrationWorkflowSummary) =>
  run.status === "running" || run.status === "cancelling";

/** One controller belongs to one authenticated environment and project. */
export class WorkflowController {
  private snapshot: WorkflowSnapshot = {
    runs: [],
    selectedRun: null,
    selectedId: null,
    busy: false,
    error: null,
    connected: false,
  };
  private readonly listeners = new Set<() => void>();
  private stopWatch: (() => void) | null = null;
  private watchGeneration = 0;
  private loadGeneration = 0;
  private pendingStart: OrchestrationWorkflowStart | null = null;

  constructor(
    private readonly transport: WorkflowTransport,
    readonly projectId: OrchestrationWorkflowStart["projectId"],
  ) {}

  getSnapshot = (): WorkflowSnapshot => this.snapshot;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(patch: Partial<WorkflowSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }

  private accept(run: OrchestrationWorkflowRun): void {
    if (run.input.projectId !== this.projectId) return;
    const previous = this.snapshot.runs.find((candidate) => candidate.id === run.id);
    if (previous && previous.revision > run.revision) return;
    const summary = {
      id: run.id,
      revision: run.revision,
      input: {
        projectId: run.input.projectId,
        mode: run.input.mode,
        prompt: run.input.prompt.slice(0, 160),
      },
      status: run.status,
      createdAt: run.createdAt,
      updatedAt: run.updatedAt,
    };
    this.publish({
      runs: [summary, ...this.snapshot.runs.filter((candidate) => candidate.id !== run.id)].slice(
        0,
        50,
      ),
      ...(this.snapshot.selectedId === run.id ? { selectedRun: run } : {}),
    });
  }

  select = (id: string): void => {
    this.stopWatch?.();
    const generation = ++this.watchGeneration;
    this.publish({
      selectedId: id,
      selectedRun: this.snapshot.selectedRun?.id === id ? this.snapshot.selectedRun : null,
      connected: false,
      error: null,
    });
    this.stopWatch = this.transport.watch(
      id,
      (run) => {
        if (generation !== this.watchGeneration) return;
        this.accept(run);
        this.publish({ connected: true, error: null });
      },
      (error) => {
        if (generation === this.watchGeneration)
          this.publish({ connected: false, error: errorText(error) });
      },
    );
  };

  refresh = async (): Promise<void> => {
    const generation = ++this.loadGeneration;
    try {
      const runs = await this.transport.list(this.projectId);
      if (generation !== this.loadGeneration) return;
      this.publish({
        runs: runs.map((run) => {
          const current = this.snapshot.runs.find((candidate) => candidate.id === run.id);
          return current && current.revision > run.revision ? current : run;
        }),
      });
      const selected = this.snapshot.selectedId ?? runs.find(active)?.id ?? runs[0]?.id;
      this.publish({ error: null });
      if (selected) this.select(selected);
    } catch (error) {
      if (generation === this.loadGeneration)
        this.publish({ error: errorText(error), connected: false });
    }
  };

  start = async (
    input: Omit<OrchestrationWorkflowStart, "requestId" | "projectId">,
  ): Promise<void> => {
    if (this.snapshot.busy) return;
    const candidate = { ...input, projectId: this.projectId };
    // An ambiguous network failure keeps the idempotency key until the request changes.
    const previous = this.pendingStart;
    this.pendingStart =
      previous &&
      JSON.stringify({ ...previous, requestId: undefined }) === JSON.stringify(candidate)
        ? previous
        : { ...candidate, requestId: browserRequestId() };
    this.publish({ busy: true, error: null });
    try {
      const run = await this.transport.start(this.pendingStart);
      this.pendingStart = null;
      this.accept(run);
      this.select(run.id);
    } catch (error) {
      this.publish({ error: errorText(error) });
    } finally {
      this.publish({ busy: false });
    }
  };

  cancel = async (id: string): Promise<void> => {
    await this.command(() => this.transport.cancel(id));
  };

  retry = async (id: string, stageId: string): Promise<void> => {
    const run = this.snapshot.runs.find((candidate) => candidate.id === id);
    if (run)
      await this.command(() => this.transport.retry({ id, stageId, revision: run.revision }));
  };

  private async command(execute: () => Promise<OrchestrationWorkflowRun>): Promise<void> {
    if (this.snapshot.busy) return;
    this.publish({ busy: true, error: null });
    try {
      const run = await execute();
      this.accept(run);
      this.select(run.id);
    } catch (error) {
      this.publish({ error: errorText(error) });
    } finally {
      this.publish({ busy: false });
    }
  }

  disconnect = (): void => {
    ++this.watchGeneration;
    ++this.loadGeneration;
    this.stopWatch?.();
    this.stopWatch = null;
    this.publish({ connected: false });
  };
}

function browserRequestId(): string {
  // @effect-diagnostics-next-line cryptoRandomUUID:off -- This synchronous browser event boundary creates only an idempotency key.
  return crypto.randomUUID();
}
