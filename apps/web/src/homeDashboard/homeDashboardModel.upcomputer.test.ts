import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId, ProjectId, ProviderInstanceId, RunId } from "@t3tools/contracts";

import { buildHomeDashboardModel } from "./homeDashboardModel";
import {
  HOME_TEST_NOW,
  homeTestProject,
  homeTestRun,
  homeTestTask,
  homeTestThread,
} from "./homeDashboard.testing";

const running = {
  status: "running" as const,
  activeRunId: RunId.make("active-run"),
  providerInstanceId: ProviderInstanceId.make("codex"),
  providerName: "Codex",
  lastError: null,
  updatedAt: HOME_TEST_NOW,
};

describe("home dashboard grouping", () => {
  it("gives requests precedence over active and completed work and excludes hidden, snoozed and removed threads", () => {
    const request = homeTestThread("Approval", {
      runtime: running,
      hasPendingApprovals: true,
      latestRun: homeTestRun(),
    });
    const working = homeTestThread("Working", { runtime: running, latestRun: homeTestRun() });
    const result = homeTestThread("Result", { latestRun: homeTestRun() });
    const model = buildHomeDashboardModel({
      threads: [
        request,
        working,
        result,
        result,
        homeTestThread("Question", { pendingSubagentRequest: "user_input" }),
        homeTestThread("Plan", { hasActionableProposedPlan: true }),
        homeTestThread("Idle", { runtime: { ...running, status: "idle", activeRunId: null } }),
        homeTestThread("Failed", { latestRun: homeTestRun("failed") }),
        homeTestThread("Failed after a result", {
          runtime: {
            ...running,
            status: "failed",
            activeRunId: null,
            lastError: "Provider disconnected",
          },
          latestRun: homeTestRun(),
        }),
        homeTestThread("Deleted", { deletedAt: HOME_TEST_NOW, hasPendingUserInput: true }),
        homeTestThread("Archived", { archivedAt: HOME_TEST_NOW, runtime: running }),
        homeTestThread("Hidden", { sidebarHidden: true, runtime: running }),
        homeTestThread("Snoozed", { snoozedUntil: "2026-12-25T12:00:00.000Z", runtime: running }),
      ],
      projects: [homeTestProject()],
      tasks: [],
      computerNames: new Map(),
      now: Date.parse(HOME_TEST_NOW),
    });
    expect(model.attention.map((row) => [row.thread.title, row.status])).toEqual([
      ["Approval", "approval"],
      ["Plan", "plan"],
      ["Question", "input"],
    ]);
    expect(model.working.map((row) => row.thread.title)).toEqual(["Working"]);
    expect(model.completed.map((row) => row.thread.title)).toEqual(["Result"]);
    expect(model.projects[0]?.activeThreadCount).toBe(4);
  });

  it("keeps remote IDs separate, counts a linked thread once per logical project, and sorts by completion time", () => {
    const project = homeTestProject();
    const secondProjectId = ProjectId.make("second-checkout");
    const grouped = {
      ...project,
      memberProjectRefs: [
        ...project.memberProjectRefs,
        { environmentId: project.environmentId, projectId: secondProjectId },
      ],
    };
    const model = buildHomeDashboardModel({
      threads: [
        homeTestThread("Shared ID", { runtime: running, linkedProjectIds: [secondProjectId] }),
        homeTestThread("Shared ID", {
          environmentId: EnvironmentId.make("remote"),
          runtime: running,
        }),
        homeTestThread("Older result", {
          updatedAt: "2026-12-24T13:00:00.000Z",
          latestRun: { ...homeTestRun(), completedAt: "2026-12-23T12:00:00.000Z" },
        }),
        homeTestThread("New result", { latestRun: homeTestRun() }),
      ],
      projects: [
        grouped,
        { ...homeTestProject("archived"), archived: true },
        { ...homeTestProject("scratch"), isScratch: true },
      ],
      tasks: [],
      computerNames: new Map([["remote", "VPS"]]),
      now: Date.parse(HOME_TEST_NOW),
    });
    expect(model.working).toHaveLength(2);
    expect(new Set(model.working.map((row) => row.key)).size).toBe(2);
    expect(model.working.find((row) => row.thread.environmentId === "remote")?.computerName).toBe(
      "VPS",
    );
    expect(model.projects).toHaveLength(1);
    expect(model.projects[0]?.activeThreadCount).toBe(1);
    expect(model.completed.map((row) => row.thread.title)).toEqual(["New result", "Older result"]);
  });

  it("keeps actionable tasks ahead of queued work and removes completed and archived tasks", () => {
    const model = buildHomeDashboardModel({
      threads: [],
      projects: [],
      computerNames: new Map(),
      now: Date.parse(HOME_TEST_NOW),
      tasks: [
        homeTestTask("queued", { status: "Queued" }),
        homeTestTask("done", { status: " done " }),
        homeTestTask("cancelled", { status: "CANCELLED" }),
        homeTestTask("archived", { archivedAt: HOME_TEST_NOW }),
        homeTestTask("running"),
        homeTestTask("review", { status: "Needs You" }),
      ],
    });
    expect(model.tasks.map((task) => task.id)).toEqual(["review", "running", "queued"]);
  });

  it("includes live task workers that the sidebar hides, without loading their finished history", () => {
    const base = homeTestThread("Worker");
    const worker = {
      ...base,
      sidebarHidden: true,
      source: { ...base.source, createdBy: "agent" as const, creationSource: "server" as const },
    };
    const active = buildHomeDashboardModel({
      threads: [{ ...worker, runtime: running }],
      projects: [],
      tasks: [],
      computerNames: new Map(),
      now: Date.parse(HOME_TEST_NOW),
    });
    expect(active.working.map((row) => row.thread.id)).toEqual([worker.id]);
    const waiting = buildHomeDashboardModel({
      threads: [{ ...worker, hasPendingUserInput: true }],
      projects: [],
      tasks: [],
      computerNames: new Map(),
      now: Date.parse(HOME_TEST_NOW),
    });
    expect(waiting.attention.map((row) => row.thread.id)).toEqual([worker.id]);
    const completed = buildHomeDashboardModel({
      threads: [{ ...worker, latestRun: homeTestRun() }],
      projects: [],
      tasks: [],
      computerNames: new Map(),
      now: Date.parse(HOME_TEST_NOW),
    });
    expect(completed.completed).toEqual([]);
  });
});
