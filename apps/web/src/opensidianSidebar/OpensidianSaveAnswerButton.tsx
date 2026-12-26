import { useState } from "react";
import { useGT } from "gt-react";
import { NotebookPenIcon } from "lucide-react";

import { Button } from "../components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../components/ui/dialog";
import { Input } from "../components/ui/input";
import { toastManager } from "../components/ui/toast";
import { getOpensidianBridge, type OpensidianBridge } from "./types";

function SaveAnswerForm({
  bridge,
  text,
  suggestedTitle,
  onSaved,
}: {
  readonly bridge: OpensidianBridge;
  readonly text: string;
  readonly suggestedTitle: string;
  readonly onSaved: () => void;
}) {
  const gt = useGT();
  const [title, setTitle] = useState(suggestedTitle.slice(0, 200));
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving || !title.trim()) return;
    setSaving(true);
    const result = await bridge.saveOpensidianNote({ title: title.trim(), text }).catch(() => null);
    setSaving(false);
    if (result?.status === "ok") {
      toastManager.add({ type: "success", title: gt("Note saved"), description: result.path });
      onSaved();
    } else {
      toastManager.add({
        type: "error",
        title:
          result?.reason === "too-large"
            ? gt("This answer exceeds the note size limit.")
            : gt("Unable to save the note. Check the maloy vault and try again."),
      });
    }
  };
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <DialogHeader>
        <DialogTitle>{gt("Save answer to Opensidian")}</DialogTitle>
        <DialogDescription>
          {gt(
            "Creates a new Markdown note in maloy. Existing notes are kept. Links such as [[Project]] stay intact.",
          )}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <Input
          aria-label={gt("Note title")}
          value={title}
          maxLength={200}
          disabled={saving}
          onChange={(event) => setTitle(event.target.value)}
        />
        <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-sans text-sm wrap-anywhere">
          {text}
        </pre>
        <div className="flex justify-end">
          <Button type="submit" disabled={saving || !title.trim()}>
            {saving ? gt("Saving…") : gt("Save new note")}
          </Button>
        </div>
      </DialogPanel>
    </form>
  );
}

export function OpensidianSaveAnswerButton({
  text,
  title,
  disabled = false,
}: {
  /** The selected assistant answer's Markdown, never the whole thread or hidden reasoning. */
  readonly text: string;
  readonly title?: string;
  readonly disabled?: boolean;
}) {
  const gt = useGT();
  const bridge = getOpensidianBridge();
  const [answer, setAnswer] = useState<{ text: string; title: string } | null>(null);
  if (!bridge || !text.trim()) return null;
  return (
    <>
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={disabled}
        onClick={() => setAnswer({ text, title: title || gt("Chat answer") })}
        aria-label={gt("Save answer to Opensidian")}
      >
        <NotebookPenIcon />
        {gt("Save note")}
      </Button>
      <Dialog
        open={answer !== null}
        onOpenChange={(open) => {
          if (!open) setAnswer(null);
        }}
      >
        <DialogPopup>
          {answer && (
            <SaveAnswerForm
              bridge={bridge}
              text={answer.text}
              suggestedTitle={answer.title}
              onSaved={() => setAnswer((current) => (current === answer ? null : current))}
            />
          )}
        </DialogPopup>
      </Dialog>
    </>
  );
}
