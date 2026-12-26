import { useState } from "react";
import { HomeDashboard } from "../homeDashboard";
import { Dialog, DialogPopup } from "../components/ui/dialog";
import { OpensidianNotesPanel } from "../opensidianSidebar/OpensidianNotesPanel";
import { getOpensidianBridge } from "../opensidianSidebar/types";

export function ConnectedHome() {
  const [notesOpen, setNotesOpen] = useState(false);
  const bridge = getOpensidianBridge();
  return (
    <>
      <HomeDashboard openNotes={() => setNotesOpen(true)} />
      <Dialog open={notesOpen} onOpenChange={setNotesOpen}>
        <DialogPopup>
          {notesOpen && bridge ? (
            <OpensidianNotesPanel bridge={bridge} onAttached={() => setNotesOpen(false)} />
          ) : null}
        </DialogPopup>
      </Dialog>
    </>
  );
}
