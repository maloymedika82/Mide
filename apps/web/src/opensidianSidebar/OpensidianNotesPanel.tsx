import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useGT } from "gt-react";
import { PaperclipIcon, ExternalLinkIcon, RefreshCwIcon } from "lucide-react";

import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { DialogDescription, DialogHeader, DialogPanel, DialogTitle } from "../components/ui/dialog";
import { toastManager } from "../components/ui/toast";
import {
  attachOpensidianNote,
  getOpensidianComposerTarget,
  getServerOpensidianComposerTarget,
  subscribeOpensidianComposer,
} from "./composerAttachment";
import type {
  OpensidianBridge,
  OpensidianNote,
  OpensidianReadResult,
  OpensidianSearchResult,
} from "./types";

export function OpensidianNotesPanel({
  bridge,
  onAttached,
}: {
  readonly bridge: OpensidianBridge;
  readonly onAttached?: () => void;
}) {
  const gt = useGT();
  const [search, setSearch] = useState({ query: "", revision: 0 });
  const [searchResult, setSearchResult] = useState<{
    request: typeof search;
    value: OpensidianSearchResult;
  } | null>(null);
  const results = searchResult?.request === search ? searchResult.value : null;
  const [selection, setSelection] = useState<string | null>(null);
  const [preview, setPreview] = useState<OpensidianReadResult | null>(null);
  const [attaching, setAttaching] = useState(false);
  const live = useRef(true);
  const target = useSyncExternalStore(
    subscribeOpensidianComposer,
    getOpensidianComposerTarget,
    getServerOpensidianComposerTarget,
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancels delivery of async attachment feedback after the panel unmounts
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- synchronizes debounced local IPC search and drops superseded responses
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void bridge.searchOpensidian(search.query).then(
        (value) => {
          if (active) setSearchResult({ request: search, value });
        },
        () => {
          if (active)
            setSearchResult({ request: search, value: { status: "error", reason: "io-error" } });
        },
      );
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [bridge, search]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the selected local note and drops a late read after selection changes
  useEffect(() => {
    if (!selection) return;
    let active = true;
    void bridge.readOpensidianNote(selection).then(
      (value) => {
        if (active) setPreview(value);
      },
      () => {
        if (active) setPreview({ status: "error", reason: "io-error" });
      },
    );
    return () => {
      active = false;
    };
  }, [bridge, selection]);

  const note: OpensidianNote | null =
    preview?.status === "ok" && preview.note.path === selection ? preview.note : null;
  const select = (relative: string) => {
    if (relative === selection) return;
    setSelection(relative);
    setPreview(null);
  };
  const attach = async () => {
    if (!target || !note || attaching) return;
    setAttaching(true);
    const accepted = await attachOpensidianNote(target, async () => {
      const value = await bridge.readOpensidianNote(note.path);
      return value.status === "ok" && live.current ? value.note : null;
    }).catch(() => false);
    if (!live.current) return;
    setAttaching(false);
    if (accepted) {
      toastManager.add({ type: "success", title: gt("Note added to the draft") });
      onAttached?.();
    } else {
      toastManager.add({
        type: "error",
        title: gt("Unable to attach note. Check the active chat and try again."),
      });
    }
  };
  const openApp = async () => {
    const opened = await bridge.openOpensidian?.().catch(() => false);
    if (!opened) toastManager.add({ type: "error", title: gt("Unable to open Opensidian") });
  };

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <DialogHeader>
        <DialogTitle>{gt("Opensidian notes")}</DialogTitle>
        <DialogDescription>
          {gt(
            "Search and read notes in maloy. Attach a note to your draft or save an answer as a new note.",
          )}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              type="search"
              aria-label={gt("Search notes")}
              placeholder={gt("Search notes")}
              value={search.query}
              maxLength={120}
              onChange={(event) => {
                setSearch({ query: event.target.value, revision: search.revision });
                setSelection(null);
                setPreview(null);
              }}
            />
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={gt("Refresh notes")}
            onClick={() => {
              setSelection(null);
              setPreview(null);
              setSearch({ ...search, revision: search.revision + 1 });
            }}
          >
            <RefreshCwIcon />
          </Button>
        </div>
        <div className="max-h-52 min-h-16 overflow-y-auto" aria-live="polite" aria-busy={!results}>
          {!results && (
            <p className="p-2 text-sm text-muted-foreground">{gt("Searching notes…")}</p>
          )}
          {results?.status === "error" && (
            <p role="alert" className="p-2 text-sm text-muted-foreground">
              {results.reason === "missing-vault"
                ? gt("The maloy vault was not found.")
                : gt("Unable to read the vault. Check its folder and permissions.")}
            </p>
          )}
          {results?.status === "ok" && (
            <>
              {results.notes.length === 0 && (
                <p className="p-2 text-sm text-muted-foreground">{gt("No notes found")}</p>
              )}
              <ul className="space-y-1">
                {results.notes.map((item) => (
                  <li key={item.path}>
                    <button
                      type="button"
                      aria-pressed={selection === item.path}
                      onClick={() => select(item.path)}
                      className="w-full rounded-lg p-2 text-start hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-accent"
                    >
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.path}
                      </span>
                      <span className="line-clamp-2 text-xs text-muted-foreground">
                        {item.excerpt}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {(results.limited || results.skipped > 0) && (
                <p className="p-2 text-xs text-muted-foreground">
                  {gt(
                    "Results are limited. Some files may be skipped; narrow your search or open the vault.",
                  )}
                </p>
              )}
            </>
          )}
        </div>
        {selection && (
          <section
            aria-label={gt("Note preview")}
            className="min-h-0 space-y-2 border-t border-border pt-3"
          >
            <h3 className="truncate text-sm font-medium">{note?.title ?? selection}</h3>
            {!preview && (
              <p role="status" className="text-sm text-muted-foreground">
                {gt("Reading note…")}
              </p>
            )}
            {preview?.status === "error" && (
              <p role="alert" className="text-sm text-muted-foreground">
                {gt(
                  "Unable to read this note. It may have moved, changed, or exceeded the size limit.",
                )}
              </p>
            )}
            {note && (
              <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-sans text-sm leading-relaxed wrap-anywhere">
                {note.text || gt("This note is empty.")}
              </pre>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!note || !note.text.trim() || !target || attaching}
              onClick={() => void attach()}
            >
              <PaperclipIcon />
              {attaching ? gt("Attaching…") : gt("Attach to draft")}
            </Button>
            {!target && (
              <p className="text-xs text-muted-foreground">
                {gt("Open an editable chat on this computer to attach a note.")}
              </p>
            )}
          </section>
        )}
        <div className="flex justify-end border-t border-border pt-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => void openApp()}>
            <ExternalLinkIcon />
            {gt("Open Opensidian")}
          </Button>
        </div>
      </DialogPanel>
    </div>
  );
}
