import {
  scopedProjectKey,
  scopedThreadKey,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import {
  threadRuntimeIsActive,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import type { ScopedTaskListItem } from "@t3tools/tasks-client/state/taskPages";
import { backgroundWorkHoldsCompletion } from "@t3tools/shared/orchestrationV2PendingBackgroundWork";

import { resolveSidebarThreadStatus, type SidebarThreadStatus } from "../components/Sidebar.logic";
import type { SidebarProjectSnapshot } from "../sidebarProjectGrouping";

export interface HomeThreadRow {
  readonly key: string;
  readonly thread: EnvironmentThreadShell;
  readonly status: SidebarThreadStatus | "plan";
  readonly projectName: string | null;
  readonly computerName: string | null;
}

export interface HomeProjectRow {
  readonly project: SidebarProjectSnapshot;
  readonly activeThreadCount: number;
}

export interface HomeDashboardModel {
  readonly attention: readonly HomeThreadRow[];
  readonly working: readonly HomeThreadRow[];
  readonly completed: readonly HomeThreadRow[];
  readonly tasks: readonly ScopedTaskListItem[];
  readonly projects: readonly HomeProjectRow[];
}

export function isHomeActiveTaskStatus(status: string): boolean {
  return !["done", "cancelled", "canceled"].includes(status.trim().toLowerCase());
}

function taskPriority(status: string): number {
  switch (status.trim().toLowerCase()) {
    case "needs you":
    case "needs input":
    case "needs review":
    case "to verify":
      return 0;
    case "in progress":
      return 1;
    case "failed":
    case "blocked":
      return 2;
    default:
      return 3;
  }
}

/** A view of the existing shells and task pages; no detail reads or second data store. */
export function buildHomeDashboardModel(input: {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly projects: readonly SidebarProjectSnapshot[];
  readonly tasks: readonly ScopedTaskListItem[];
  readonly computerNames: ReadonlyMap<string, string>;
  readonly now: number;
}): HomeDashboardModel {
  const projectNames = new Map(
    input.projects.flatMap((project) =>
      project.memberProjectRefs.map((ref) => [scopedProjectKey(ref), project.displayName] as const),
    ),
  );
  const attention: HomeThreadRow[] = [];
  const working: HomeThreadRow[] = [];
  const completed: HomeThreadRow[] = [];
  const activeThreads = new Map<string, Set<string>>();
  const seen = new Set<string>();
  for (const thread of input.threads) {
    const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    // Task workers stay out of the sidebar; their live shells still belong on Home.
    const workerThread =
      thread.source.createdBy === "agent" && thread.source.creationSource === "server";
    if (
      seen.has(key) ||
      thread.archivedAt !== null ||
      thread.deletedAt !== null ||
      (thread.sidebarHidden && !workerThread)
    )
      continue;
    seen.add(key);
    if (thread.snoozedUntil !== null && Date.parse(thread.snoozedUntil) > input.now) continue;
    const status = resolveSidebarThreadStatus(thread);
    const row: HomeThreadRow = {
      key,
      thread,
      status,
      projectName:
        projectNames.get(
          scopedProjectKey({ environmentId: thread.environmentId, projectId: thread.projectId }),
        ) ?? null,
      computerName: input.computerNames.get(thread.environmentId) ?? null,
    };
    const needsResponse = ["approval", "input", "request"].includes(status);
    const active =
      threadRuntimeIsActive(thread.runtime) ||
      backgroundWorkHoldsCompletion(thread.pendingBackgroundTasks);
    if (needsResponse || thread.hasActionableProposedPlan) {
      attention.push({ ...row, status: needsResponse ? status : "plan" });
    } else if (active) {
      working.push(row);
    } else if (
      !thread.sidebarHidden &&
      (status === "ready" || status === "waiting") &&
      thread.latestRun?.status === "completed" &&
      thread.latestRun.completedAt !== null
    ) {
      completed.push(row);
    }
    if (needsResponse || active || thread.hasActionableProposedPlan) {
      const refs = new Set([thread.projectId, ...(thread.linkedProjectIds ?? [])]);
      for (const projectId of refs) {
        const projectKey = scopedProjectKey({ environmentId: thread.environmentId, projectId });
        const keys = activeThreads.get(projectKey) ?? new Set<string>();
        keys.add(key);
        activeThreads.set(projectKey, keys);
      }
    }
  }
  const byUpdatedAt = (left: HomeThreadRow, right: HomeThreadRow) =>
    right.thread.updatedAt.localeCompare(left.thread.updatedAt) ||
    left.key.localeCompare(right.key);
  attention.sort(byUpdatedAt);
  working.sort(byUpdatedAt);
  completed.sort(
    (left, right) =>
      (right.thread.latestRun?.completedAt ?? "").localeCompare(
        left.thread.latestRun?.completedAt ?? "",
      ) || byUpdatedAt(left, right),
  );
  const tasks = input.tasks
    .filter((task) => task.archivedAt == null && isHomeActiveTaskStatus(task.status))
    .toSorted(
      (left, right) =>
        taskPriority(left.status) - taskPriority(right.status) ||
        right.updatedAt.localeCompare(left.updatedAt) ||
        left.id.localeCompare(right.id),
    );
  const projects = input.projects
    .filter((project) => !project.archived && !project.isScratch)
    .map((project) => ({
      project,
      activeThreadCount: new Set(
        project.memberProjectRefs.flatMap((ref) => [
          ...(activeThreads.get(scopedProjectKey(ref)) ?? []),
        ]),
      ).size,
    }))
    .toSorted(
      (left, right) =>
        right.activeThreadCount - left.activeThreadCount ||
        Number(right.project.pinned) - Number(left.project.pinned),
    );
  return { attention, working, completed, tasks, projects };
}
