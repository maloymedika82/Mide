import { Link } from "@tanstack/react-router";
import { msg, T, useGT, useMessages } from "gt-react";
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  CheckIcon,
  FolderIcon,
  ListTodoIcon,
  MessageSquareIcon,
} from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import { useNowMinute } from "../hooks/useNowMinute";
import { formatRelativeTimeLabel } from "../timestampFormat";
import type { WaitingWorkspaceEnvironment } from "../state/workspace";
import {
  homeProjectLink,
  homeTaskLink,
  homeTasksLink,
  homeThreadLink,
} from "./homeDashboardNavigation";
import type { HomeDashboardModel, HomeThreadRow } from "./homeDashboardModel";
import { PixelMascot } from "./PixelMascot";
import "./PixelMascot.css";

export interface HomeDashboardActions {
  readonly openNotes: () => void;
  readonly openOrchestration?: (() => void) | undefined;
}

export interface HomeDashboardViewProps extends HomeDashboardActions {
  readonly model: HomeDashboardModel;
  readonly loading: boolean;
  readonly waitingOn: readonly WaitingWorkspaceEnvironment[];
  readonly tasksStatus: "loading" | "ready" | "error" | "offline";
  readonly tasksHaveMore: boolean;
  readonly reloadTasks: () => void;
}

const ROW_CLASS =
  "group flex min-h-14 min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";
const STATUS_LABELS: Record<HomeThreadRow["status"], string> = {
  approval: msg("Pending Approval"),
  input: msg("Awaiting Input"),
  request: msg("Guest Request"),
  plan: msg("Review plan"),
  preparing: msg("Setting up"),
  working: msg("Working"),
  waiting: msg("Waiting"),
  connecting: msg("Connecting"),
  reconnecting: msg("Reconnecting"),
  offline: msg("Offline"),
  failed: msg("Failed"),
  limited: msg("Limited"),
  ready: msg("Ready"),
};

function Section(props: {
  readonly title: string;
  readonly count?: number;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="mb-2 flex min-h-8 items-center gap-2 px-3">
        <h2 id={id} className="text-sm font-medium">
          {props.title}
        </h2>
        {props.count === undefined ? null : (
          <span className="text-xs text-muted-foreground tabular-nums">{props.count}</span>
        )}
        <div className="ml-auto">{props.action}</div>
      </div>
      {props.children}
    </section>
  );
}

function EmptyRow(props: { readonly children: ReactNode }) {
  return (
    <p className="px-3 py-4 text-sm leading-relaxed text-muted-foreground">{props.children}</p>
  );
}

function ThreadSection(props: {
  readonly title: string;
  readonly rows: readonly HomeThreadRow[];
  readonly empty: string;
  readonly completed?: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const minute = useNowMinute();
  const now = Date.parse(`${minute}:00.000Z`);
  const [expanded, setExpanded] = useState(false);
  return (
    <Section title={props.title} count={props.rows.length}>
      {props.rows.length === 0 ? (
        <EmptyRow>{props.empty}</EmptyRow>
      ) : (
        <ul className="space-y-0.5">
          {props.rows.slice(0, expanded ? undefined : 5).map((row) => (
            <li key={row.key}>
              <Link
                {...homeThreadLink(row.thread.environmentId, row.thread.id)}
                className={ROW_CLASS}
              >
                {props.completed ? (
                  <CheckIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-success-foreground"
                  />
                ) : (
                  <MessageSquareIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-foreground">
                    {row.thread.title || gt("Untitled thread")}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[
                      row.projectName,
                      row.thread.runtime?.providerName ?? row.thread.providerInstanceId,
                      row.computerName,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span
                  className={cn(
                    "max-w-28 shrink-0 text-right text-xs",
                    ["approval", "input", "request", "plan"].includes(row.status)
                      ? "text-warning-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {props.completed ? gt("Completed") : m(STATUS_LABELS[row.status])}
                  {props.completed && row.thread.latestRun?.completedAt ? (
                    <time
                      dateTime={row.thread.latestRun.completedAt}
                      className="block text-muted-foreground"
                    >
                      {formatRelativeTimeLabel(row.thread.latestRun.completedAt, now, m)}
                    </time>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {props.rows.length > 5 ? (
        <div className="mt-1 px-3">
          <Button
            variant="ghost-muted"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
          >
            {expanded ? gt("Show less") : gt("Show all {count}", { count: props.rows.length })}
          </Button>
        </div>
      ) : null}
    </Section>
  );
}

export function HomeDashboardView(props: HomeDashboardViewProps) {
  const gt = useGT();
  const { model } = props;
  const [showAllProjects, setShowAllProjects] = useState(false);
  const tasksUnavailable = props.tasksStatus === "error" || props.tasksStatus === "offline";
  return (
    <section
      aria-label={gt("Home")}
      aria-busy={props.loading}
      className="h-full min-h-0 overflow-y-auto overscroll-contain scrollbar-gutter-both text-foreground"
    >
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4 px-3">
          <div className="flex items-start gap-3">
            <PixelMascot />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">
                <T>Home</T>
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                <T>Your work, at a glance.</T>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm-touch" onClick={props.openNotes}>
              <BookOpenIcon aria-hidden="true" />
              <T>Open notes</T>
            </Button>
            {props.openOrchestration ? (
              <Button variant="ghost" size="sm-touch" onClick={props.openOrchestration}>
                <T>Orchestration</T>
                <ArrowUpRightIcon aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </header>

        {props.loading ? (
          <p role="status" className="mb-6 px-3 text-sm text-muted-foreground">
            <T>Loading your workspace…</T>
          </p>
        ) : null}
        {props.waitingOn.length > 0 ? (
          <div
            role="status"
            className="mb-6 rounded-lg border border-border bg-muted/30 px-3 py-3 text-sm text-muted-foreground"
          >
            <T>Some computers have not shared their latest data. Available work is shown below.</T>
            <ul className="mt-1 text-xs">
              {props.waitingOn.map((environment) => (
                <li key={environment.environmentId}>
                  {environment.label}: {environment.unreachable ? gt("Offline") : gt("Connecting")}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="grid min-w-0 gap-x-10 gap-y-8 lg:grid-cols-2">
          <ThreadSection
            title={gt("Needs your response")}
            rows={model.attention}
            empty={
              props.loading || props.waitingOn.length > 0
                ? gt("Waiting for current requests.")
                : gt("Nothing waiting on you.")
            }
          />
          <ThreadSection
            title={gt("Working now")}
            rows={model.working}
            empty={
              props.loading || props.waitingOn.length > 0
                ? gt("Waiting for current activity.")
                : gt("No chats or agents are working right now.")
            }
          />
          <ThreadSection
            title={gt("Recent results")}
            rows={model.completed.slice(0, 10)}
            completed
            empty={
              props.loading || props.waitingOn.length > 0
                ? gt("Results will appear as computers connect.")
                : gt("Completed work will appear here.")
            }
          />
          <Section
            title={gt("Active tasks")}
            action={
              <Button variant="ghost-muted" size="sm-touch" render={<Link {...homeTasksLink} />}>
                <T>All tasks</T>
                <ArrowUpRightIcon aria-hidden="true" />
              </Button>
            }
          >
            {props.tasksStatus === "loading" ? (
              <p role="status" className="px-3 py-2 text-sm text-muted-foreground">
                <T>Loading tasks…</T>
              </p>
            ) : null}
            {tasksUnavailable ? (
              <div role="status" className="px-3 py-2 text-sm text-muted-foreground">
                <p>
                  <T>Tasks could not be refreshed. Available tasks are shown.</T>
                </p>
                <div className="mt-2">
                  <Button variant="outline" size="sm-touch" onClick={props.reloadTasks}>
                    <T>Retry</T>
                  </Button>
                </div>
              </div>
            ) : null}
            <ul className="space-y-0.5">
              {model.tasks.slice(0, 6).map((task) => (
                <li key={`${task.environmentId}:${task.id}`}>
                  <Link {...homeTaskLink(task.environmentId, task.id)} className={ROW_CLASS}>
                    <ListTodoIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{task.title}</span>
                      {task.projectName ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {task.projectName}
                        </span>
                      ) : null}
                    </span>
                    <span className="max-w-28 shrink-0 text-right text-xs text-muted-foreground">
                      {task.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {model.tasks.length === 0 && props.tasksStatus === "ready" ? (
              <EmptyRow>
                {props.waitingOn.length > 0
                  ? gt("Tasks will appear as computers connect.")
                  : gt("No active worker tasks.")}
              </EmptyRow>
            ) : null}
            {props.tasksHaveMore || model.tasks.length > 6 ? (
              <p className="px-3 pt-2 text-xs text-muted-foreground">
                <T>Open All tasks for the full list.</T>
              </p>
            ) : null}
          </Section>
          <div className="lg:col-span-2">
            <Section
              title={gt("Projects")}
              count={model.projects.length}
              action={
                model.projects.length > 9 ? (
                  <Button
                    variant="ghost-muted"
                    size="sm-touch"
                    aria-expanded={showAllProjects}
                    onClick={() => setShowAllProjects(!showAllProjects)}
                  >
                    {showAllProjects ? gt("Show less") : gt("Show all")}
                  </Button>
                ) : null
              }
            >
              {model.projects.length === 0 ? (
                <EmptyRow>
                  {props.loading || props.waitingOn.length > 0
                    ? gt("Waiting for projects.")
                    : gt("Your projects will appear here.")}
                </EmptyRow>
              ) : (
                <ul className="grid min-w-0 gap-0.5 sm:grid-cols-2 lg:grid-cols-3">
                  {model.projects
                    .slice(0, showAllProjects ? undefined : 9)
                    .map(({ project, activeThreadCount }) => (
                      <li key={project.projectKey} className="min-w-0">
                        <Link {...homeProjectLink(project.projectKey)} className={ROW_CLASS}>
                          <FolderIcon
                            aria-hidden="true"
                            className="size-4 shrink-0 text-muted-foreground"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm">{project.displayName}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {activeThreadCount > 0
                                ? gt(
                                    "{count, plural, one {{count} active chat} other {{count} active chats}}",
                                    { count: activeThreadCount },
                                  )
                                : gt("Open project")}
                            </span>
                          </span>
                          <ArrowUpRightIcon
                            aria-hidden="true"
                            className="size-3.5 shrink-0 text-muted-foreground"
                          />
                        </Link>
                      </li>
                    ))}
                </ul>
              )}
            </Section>
          </div>
        </div>
      </div>
    </section>
  );
}
