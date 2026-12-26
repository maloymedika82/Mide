import { useGT } from "gt-react";
import { SidebarInset } from "../components/ui/sidebar";
import { WorkspacePageHeader } from "../components/WorkspacePageHeader";
import { isElectron } from "../env";
import { workspaceAreaProps } from "../lib/workspaceFocus";
import { useHomeDashboard } from "./useHomeDashboard";
import { HomeDashboardView, type HomeDashboardActions } from "./HomeDashboardView";

export function HomeDashboard(props: HomeDashboardActions) {
  const data = useHomeDashboard();
  const gt = useGT();
  return (
    <SidebarInset
      {...workspaceAreaProps("home", 1, gt("Home", { $context: "the home screen" }))}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      {isElectron ? <WorkspacePageHeader electron /> : null}
      <div className="min-h-0 flex-1">
        <HomeDashboardView {...data} {...props} />
      </div>
    </SidebarInset>
  );
}
