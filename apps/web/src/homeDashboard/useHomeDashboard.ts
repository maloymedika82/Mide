import { useTaskPages } from "../../../../packages/tasks-web/src/ui/useTaskPages";
import { ALL_FILTER } from "../../../../packages/tasks-web/src/ui/pageFilters";
import {
  useSidebarProjectSnapshots,
  useTasksWorkspaceData,
} from "../../../../packages/tasks-web/src/ui/useWorkspaceData";
import { useNowMinute } from "../hooks/useNowMinute";
import { useSidebarComputerScope } from "../sidebarComputers/sidebarComputerSelection";
import { useQuietThreadShells, useWorkspaceDelivery, useWorkspaceKnown } from "../state/entities";
import { useEnvironments } from "../state/environments";
import { buildHomeDashboardModel, isHomeActiveTaskStatus } from "./homeDashboardModel";

const NO_TAGS: readonly string[] = [];

export function useHomeDashboard() {
  const threads = useQuietThreadShells();
  const projects = useSidebarProjectSnapshots();
  const known = useWorkspaceKnown();
  const delivery = useWorkspaceDelivery();
  const scope = useSidebarComputerScope();
  const { environments } = useEnvironments();
  const workspace = useTasksWorkspaceData(false);
  const pages = useTaskPages(
    workspace.taskTargets,
    null,
    ALL_FILTER,
    NO_TAGS,
    "active",
    ALL_FILTER,
    isHomeActiveTaskStatus,
  );
  const minute = useNowMinute();
  const model = buildHomeDashboardModel({
    threads: threads.filter((thread) => scope === null || scope.has(thread.environmentId)),
    projects,
    tasks: pages.tasks,
    computerNames: new Map(
      environments.map((environment) => [environment.environmentId, environment.label]),
    ),
    now: Date.parse(`${minute}:00.000Z`),
  });
  return {
    model,
    loading: !known,
    waitingOn: delivery.waitingOn.filter(
      (environment) => scope === null || scope.has(environment.environmentId),
    ),
    tasksStatus: !known && workspace.taskTargets.length === 0 ? ("loading" as const) : pages.status,
    tasksHaveMore: pages.hasMore || [...pages.groupPaging.values()].some((group) => group.hasMore),
    reloadTasks: pages.reload,
  };
}
