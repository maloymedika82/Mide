/* oxlint-disable t3code/no-untranslated-copy -- Test fixtures contain user-authored titles and computer names. */
import { EnvironmentId, ProjectId, RunId, ThreadId } from "@t3tools/contracts";
import { TaskId, TaskRank } from "@t3tools/tasks-contracts/v1";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { ScopedTaskListItem } from "@t3tools/tasks-client/state/taskPages";
import { scopedProjectKey } from "@t3tools/client-runtime/environment";

import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";
import { makeThreadFixture } from "../test-fixtures";

export const HOME_TEST_NOW = "2026-12-24T12:00:00.000Z";
export const HOME_TEST_ENVIRONMENT = EnvironmentId.make("home-local");

export function homeTestProject(
  id = "home-project",
  environmentId = HOME_TEST_ENVIRONMENT,
): SidebarProjectSnapshot {
  const ref = { environmentId, projectId: ProjectId.make(id) };
  const project = {
    environmentId,
    id: ref.projectId,
    title: id === "home-project" ? "Research" : id,
    workspaceRoot: `/work/${id}`,
    repositoryIdentity: null,
    defaultModelSelection: null,
    projectIcon: null,
    scripts: [],
    createdAt: HOME_TEST_NOW,
    updatedAt: HOME_TEST_NOW,
  };
  return {
    ...project,
    projectKey: scopedProjectKey(ref),
    displayName: project.title,
    groupedProjectCount: 1,
    environmentPresence: "local-only",
    allRemoteMembersAreDesktopLocal: false,
    allRemoteMembersAreWsl: false,
    memberProjects: [
      { ...project, physicalProjectKey: scopedProjectKey(ref), environmentLabel: "This computer" },
    ],
    memberProjectRefs: [ref],
    remoteEnvironmentLabels: [],
    pinned: false,
    archived: false,
  };
}

export function homeTestThread(
  id: string,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell {
  return makeThreadFixture({
    id: ThreadId.make(id),
    environmentId: HOME_TEST_ENVIRONMENT,
    projectId: ProjectId.make("home-project"),
    title: id,
    updatedAt: HOME_TEST_NOW,
    ...overrides,
  });
}

export function homeTestRun(
  status: NonNullable<EnvironmentThreadShell["latestRun"]>["status"] = "completed",
) {
  return {
    runId: RunId.make("home-run"),
    status,
    requestedAt: HOME_TEST_NOW,
    startedAt: HOME_TEST_NOW,
    completedAt: status === "completed" ? HOME_TEST_NOW : null,
    assistantMessageId: null,
  };
}

export function homeTestTask(
  id: string,
  overrides: Partial<ScopedTaskListItem> = {},
): ScopedTaskListItem {
  return {
    id: TaskId.make(id),
    rank: TaskRank.make("8000000000000000"),
    environmentId: HOME_TEST_ENVIRONMENT,
    projectId: ProjectId.make("home-project"),
    projectName: "Research",
    title: id,
    status: "In Progress",
    priority: null,
    createdBy: "user",
    assigneeAgentRunId: null,
    sourceThreadId: null,
    sourceRunId: null,
    rootThreadId: null,
    parentTaskId: null,
    parentRunId: null,
    metadata: null,
    tags: [],
    createdAt: HOME_TEST_NOW,
    updatedAt: HOME_TEST_NOW,
    archivedAt: null,
    notBefore: null,
    triggerChangedAt: HOME_TEST_NOW,
    audience: "agent",
    kind: "task",
    runCounts: [],
    ...overrides,
  };
}
