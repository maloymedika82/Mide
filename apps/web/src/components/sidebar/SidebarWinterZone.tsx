import { FolderIcon, ListTodoIcon, MessageSquarePlusIcon } from "lucide-react";
import { T } from "gt-react";
import { Link } from "@tanstack/react-router";

import { PixelMascot } from "../../homeDashboard/PixelMascot";
import { homeTasksLink } from "../../homeDashboard/homeDashboardNavigation";
import "../../homeDashboard/PixelMascot.css";

export function SidebarWinterZone() {
  return (
    <div
      data-winter-zone="true"
      data-pixel-snow-panel="true"
      className="mx-2 my-1 rounded-xl border border-border/50 bg-background/20 px-2 py-1.5"
    >
      <div className="flex items-center justify-between">
        <PixelMascot />
        <span className="text-3xs uppercase tracking-tight text-muted-foreground/70">
          <T>maloy winter</T>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1 pb-1">
        <Link
          to="/"
          className="flex flex-col items-center gap-0.5 rounded-md p-1 text-3xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <MessageSquarePlusIcon className="size-3.5" />
          <T>Chat</T>
        </Link>
        <Link
          {...homeTasksLink}
          className="flex flex-col items-center gap-0.5 rounded-md p-1 text-3xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ListTodoIcon className="size-3.5" />
          <T>Tasks</T>
        </Link>
        <Link
          to="/settings/projects"
          className="flex flex-col items-center gap-0.5 rounded-md p-1 text-3xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <FolderIcon className="size-3.5" />
          <T>Projects</T>
        </Link>
      </div>
    </div>
  );
}
