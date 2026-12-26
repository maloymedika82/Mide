import { NotebookPenIcon } from "lucide-react";
import { useGT } from "gt-react";
import { useState } from "react";

import { SidebarCompactTooltip } from "../adaptiveSidebar/adaptiveSidebar";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "../components/ui/sidebar";
import { Dialog, DialogPopup } from "../components/ui/dialog";
import { SIDEBAR_AFTER_SEARCH_GAP, SIDEBAR_MENU_SCOPE } from "../sidebarMetrics/sidebarMetrics";
import { cn } from "../lib/utils";
import { OpensidianNotesPanel } from "./OpensidianNotesPanel";
import { getOpensidianBridge } from "./types";

export function OpensidianSidebarButton() {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const bridge = getOpensidianBridge();
  if (!bridge) return null;

  return (
    <>
      <div className={cn(SIDEBAR_AFTER_SEARCH_GAP, SIDEBAR_MENU_SCOPE)}>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarCompactTooltip label={gt("Opensidian")}>
              <SidebarMenuButton
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={open}
              >
                <NotebookPenIcon />
                <span className="flex-1 truncate">{gt("Opensidian")}</span>
              </SidebarMenuButton>
            </SidebarCompactTooltip>
          </SidebarMenuItem>
        </SidebarMenu>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup>
          {open && <OpensidianNotesPanel bridge={bridge} onAttached={() => setOpen(false)} />}
        </DialogPopup>
      </Dialog>
    </>
  );
}
