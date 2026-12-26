import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render";
import "../index.css";
import { HomeDashboardView, type HomeDashboardViewProps } from "./HomeDashboardView";
import { buildHomeDashboardModel } from "./homeDashboardModel";
import { ProviderInstanceId, RunId } from "@t3tools/contracts";
import {
  HOME_TEST_NOW,
  homeTestProject,
  homeTestRun,
  homeTestTask,
  homeTestThread,
} from "./homeDashboard.testing";

function props(): HomeDashboardViewProps {
  return {
    model: buildHomeDashboardModel({
      threads: [
        homeTestThread("Review the deployment", { hasPendingUserInput: true }),
        homeTestThread("Literature review", { latestRun: homeTestRun() }),
        homeTestThread("Summarize the findings", {
          runtime: {
            status: "running",
            activeRunId: RunId.make("working-run"),
            providerInstanceId: ProviderInstanceId.make("codex"),
            providerName: "Codex",
            lastError: null,
            updatedAt: HOME_TEST_NOW,
          },
        }),
      ],
      projects: [homeTestProject()],
      tasks: [homeTestTask("Verify the research")],
      computerNames: new Map(),
      now: Date.parse(HOME_TEST_NOW),
    }),
    loading: false,
    waitingOn: [],
    tasksStatus: "ready",
    tasksHaveMore: false,
    openNotes: vi.fn(),
    reloadTasks: vi.fn(),
  };
}

it("opens real scoped thread, task and project destinations and supports keyboard activation", async () => {
  await page.viewport(1280, 900);
  const data = props();
  await using screen = await render(<HomeDashboardView {...data} />);
  await screen.getByRole("button", { name: "Open notes" }).click();
  expect(data.openNotes).toHaveBeenCalledOnce();
  await expect
    .element(screen.getByRole("button", { name: "Orchestration", exact: true }))
    .not.toBeInTheDocument();

  const thread = screen.getByRole("link", { name: /Review the deployment/ });
  thread.element().focus();
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() =>
    expect(decodeURIComponent(screen.router?.state.location.pathname ?? "")).toBe(
      "/home-local/Review the deployment",
    ),
  );

  await screen.getByRole("link", { name: /Verify the research/ }).click();
  await vi.waitFor(() => {
    expect(screen.router?.state.location.pathname).toBe("/tasks");
    expect(screen.router?.state.location.search).toEqual({
      task: "home-local:Verify the research",
    });
  });
  await screen.getByRole("link", { name: /Research 2 active chats/ }).click();
  await vi.waitFor(() =>
    expect(decodeURIComponent(screen.router?.state.location.pathname ?? "")).toBe(
      "/projects/home-local:home-project",
    ),
  );
});

it("fits a narrow view, keeps stale rows during an error, and offers the real retry action", async () => {
  await page.viewport(390, 900);
  const data = props();
  const container = document.createElement("div");
  container.className = "w-[360px] h-[800px]";
  await using screen = await render(
    <HomeDashboardView {...data} tasksStatus="error" openOrchestration={vi.fn()} />,
    { container },
  );
  await expect.element(screen.getByRole("link", { name: /Verify the research/ })).toBeVisible();
  await screen.getByRole("button", { name: "Retry", exact: true }).click();
  expect(data.reloadTasks).toHaveBeenCalledOnce();
  const main = screen.getByRole("region", { name: "Home", exact: true }).element();
  expect(main.scrollWidth).toBeLessThanOrEqual(main.clientWidth);
  expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth);
  await expect
    .element(page.getByRole("button", { name: "Orchestration", exact: true }))
    .toBeVisible();
});
