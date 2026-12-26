import { it, expect } from "vite-plus/test";
import { ProjectId, ProviderInstanceId } from "@t3tools/contracts";
import type {
  OrchestrationWorkflowRun,
  OrchestrationWorkflowStart,
} from "@t3tools/contracts/orchestrationWorkflow";
import { WorkflowController, type WorkflowTransport } from "./controller";

const projectId = ProjectId.make("project");
const input = {
  mode: "orchestration" as const,
  prompt: "A bounded task",
  seats: ["one", "two", "three"].map((model) => ({
    model,
    instanceId: ProviderInstanceId.make(`provider-${model}`),
  })),
};
function run(id: string, revision = 1): OrchestrationWorkflowRun {
  return {
    id,
    revision,
    input: { ...input, projectId, requestId: id },
    status: "running",
    stages: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    error: null,
  };
}
function transport() {
  const watches: Array<{
    id: string;
    receive: (value: OrchestrationWorkflowRun) => void;
    failed: (error: unknown) => void;
    stopped: boolean;
  }> = [];
  const starts: Array<OrchestrationWorkflowStart> = [];
  let failStart = false;
  const api: WorkflowTransport = {
    list: async () => [run("saved")],
    start: async (request) => {
      starts.push(request);
      if (failStart) {
        failStart = false;
        throw new Error("Connection lost after send");
      }
      return run(request.requestId);
    },
    retry: async ({ id }) => run(id, 4),
    cancel: async (id) => ({ ...run(id, 5), status: "cancelling" }),
    watch: (id, receive, failed) => {
      const watch = { id, receive, failed, stopped: false };
      watches.push(watch);
      return () => {
        watch.stopped = true;
      };
    },
  };
  return {
    api,
    starts,
    watches,
    failNextStart: () => {
      failStart = true;
    },
  };
}

it("reuses an ambiguous start request ID and ignores events from an earlier selected run", async () => {
  const fake = transport();
  const controller = new WorkflowController(fake.api, projectId);
  fake.failNextStart();
  await controller.start(input);
  expect(controller.getSnapshot().error).toContain("Connection lost");
  await controller.start(input);
  expect(fake.starts[1]!.requestId).toBe(fake.starts[0]!.requestId);
  const first = fake.watches[0]!;
  first.receive(run(first.id, 3));
  expect(controller.getSnapshot().selectedRun?.revision).toBe(3);
  first.receive(run(first.id, 2));
  expect(controller.getSnapshot().selectedRun?.revision).toBe(3);
  controller.select("other");
  first.receive(run(first.id, 9));
  expect(controller.getSnapshot().selectedId).toBe("other");
  expect(controller.getSnapshot().selectedRun).toBeNull();
  expect(first.stopped).toBe(true);
  controller.disconnect();
  expect(fake.watches[1]!.stopped).toBe(true);
});

it("loads persisted history and exposes subscription failure without hiding saved results", async () => {
  const fake = transport();
  const controller = new WorkflowController(fake.api, projectId);
  await controller.refresh();
  expect(controller.getSnapshot().selectedId).toBe("saved");
  const watch = fake.watches[0]!;
  watch.receive({ ...run("saved", 7), status: "partial", error: "One model failed" });
  watch.failed(new Error("Disconnected"));
  expect(controller.getSnapshot().connected).toBe(false);
  expect(controller.getSnapshot().selectedRun?.status).toBe("partial");
  expect(controller.getSnapshot().error).toBe("Disconnected");
  controller.disconnect();
});
