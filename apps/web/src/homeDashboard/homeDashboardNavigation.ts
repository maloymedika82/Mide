import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { taskKey } from "../../../../packages/tasks-web/src/ui/shared";
import { buildThreadRouteParams } from "../threadRoutes";

export function homeThreadLink(environmentId: EnvironmentId, threadId: ThreadId) {
  return {
    to: "/$environmentId/$threadId" as const,
    params: buildThreadRouteParams(scopeThreadRef(environmentId, threadId)),
  };
}

export function homeProjectLink(projectKey: string) {
  return { to: "/projects/$projectKey" as const, params: { projectKey } };
}

export function homeTaskLink(environmentId: EnvironmentId, taskId: string) {
  // Tasks registers its route through the product feature, outside the generated core route tree.
  return {
    to: "/tasks" as string,
    search: { task: taskKey({ environmentId, id: taskId }) } as never,
  };
}

export const homeTasksLink = { to: "/tasks" as string, search: { view: "table" } as never };
