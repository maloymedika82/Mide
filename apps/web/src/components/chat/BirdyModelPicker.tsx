import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { T, useGT } from "gt-react";
import type {
  EnvironmentId,
  ModelSelection,
  ProviderDriverKind,
  ProviderInstanceId,
  ProviderOptionSelection,
} from "@t3tools/contracts";
import { getProviderOptionDescriptors } from "@t3tools/shared/model";
import { rankModelPickerSearch } from "@t3tools/client-runtime/model-search";
import { getProviderModelCapabilities } from "../../providerModels";
import { type ProviderInstanceEntry, isProviderInstancePickerReady } from "../../providerInstances";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { getTriggerDisplayModelName, type ModelEsque } from "./providerIconUtils";
import {
  NatboxModelFilter,
  isAnyModel,
  isNatboxModel,
  useModelSourceFilter,
} from "./NatboxModelFilter";
import "./BirdyEffortSnow.css";
import {
  birdyLevels,
  birdyLevelAtX,
  birdySearch,
  type BirdyGesture,
} from "./BirdyModelPicker.logic";

export function BirdyModelPicker(props: {
  environmentId: EnvironmentId | null;
  activeInstanceId: ProviderInstanceId;
  model: string;
  selectedModelOptions?: ModelSelection["options"];
  instanceEntries: readonly ProviderInstanceEntry[];
  modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, readonly ModelEsque[]>;
  lockedProvider: ProviderDriverKind | null;
  lockedContinuationGroupKey?: string | null | undefined;
  getModelDisabledReason?:
    | ((instanceId: ProviderInstanceId, model: string) => string | null)
    | undefined;
  searchInputRef: RefObject<HTMLInputElement | null>;
  gesture: BirdyGesture | null;
  onSelect: (
    instance: ProviderInstanceId,
    model: string,
    options: readonly ProviderOptionSelection[],
  ) => void;
  onClose: () => void;
  onAdvanced: () => void;
  onGestureEnd: () => void;
}) {
  const gt = useGT();
  const { searchInputRef } = props;
  const [query, setQuery] = useState("");
  const [instance, setInstance] = useState(props.activeInstanceId);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ key: string; index: number } | null>(null);
  const [rowGesture, setRowGesture] = useState<BirdyGesture | null>(null);
  const gesture = rowGesture ?? props.gesture;
  const root = useRef<HTMLDivElement>(null);
  const modelSourceFilter = useModelSourceFilter(props.environmentId);
  const entries = props.instanceEntries.filter(isProviderInstancePickerReady);
  const allModels = entries.flatMap((entry) =>
    (props.modelOptionsByInstance.get(entry.instanceId) ?? [])
      .filter((model) => !model.isUnavailable)
      .map((model) => {
        const descriptors = getProviderOptionDescriptors({
          caps: getProviderModelCapabilities(entry.models, model.slug, entry.driverKind),
          selections:
            entry.instanceId === props.activeInstanceId && model.slug === props.model
              ? props.selectedModelOptions
              : undefined,
        });
        const levels = birdyLevels(descriptors, gt("Off"), gt("On"));
        const current = levels.findIndex((level) =>
          descriptors.some(
            (descriptor) =>
              descriptor.id === level.option?.id && descriptor.currentValue === level.option?.value,
          ),
        );
        const disabled =
          props.lockedProvider !== null &&
          (entry.driverKind !== props.lockedProvider ||
            (props.lockedContinuationGroupKey &&
              entry.continuationGroupKey &&
              props.lockedContinuationGroupKey !== entry.continuationGroupKey))
            ? gt("Unavailable")
            : props.getModelDisabledReason?.(entry.instanceId, model.slug);
        return {
          ...model,
          entry,
          key: `${entry.instanceId}:${model.slug}`,
          driverKind: entry.driverKind,
          levels,
          selectedLevelIndex: Math.max(0, current),
          disabled,
        };
      }),
  );
  const canFilterNatbox = allModels.some((model) => isNatboxModel(model) && !model.disabled);
  const canFilterAnyModel = allModels.some((model) => isAnyModel(model) && !model.disabled);
  const sourceFilter =
    (modelSourceFilter.source === "natbox" && canFilterNatbox) ||
    (modelSourceFilter.source === "anymodel" && canFilterAnyModel)
      ? modelSourceFilter.source
      : "all";
  const isSourceFiltered = sourceFilter !== "all";
  const candidates = allModels.filter((model) =>
    sourceFilter === "natbox"
      ? isNatboxModel(model)
      : sourceFilter === "anymodel"
        ? isAnyModel(model)
        : query.trim() || model.entry.instanceId === instance,
  );
  const results = candidates.flatMap((model) => {
    const search = birdySearch(query, model.levels);
    const matched =
      !search.query ||
      rankModelPickerSearch([model], search.query, (item) => ({
        name: item.name,
        slug: item.slug,
        shortName: item.shortName ?? "",
        subProvider: item.subProvider ?? "",
        driverKind: item.driverKind,
        providerDisplayName: item.entry.displayName,
        isFavorite: false,
      })).length > 0;
    return matched ? [{ ...model, searchLevel: search.level }] : [];
  });
  const activeKey = results.some((model) => model.key === highlight) ? highlight : results[0]?.key;
  const levelIndex = (model: (typeof results)[number]) =>
    preview?.key === model.key ? preview.index : (model.searchLevel ?? model.selectedLevelIndex);
  const commit = (model: (typeof results)[number], index = levelIndex(model)) => {
    if (model.disabled) return;
    const option = model.levels[index]?.option;
    props.onSelect(model.entry.instanceId, model.slug, option ? [option] : []);
    props.onClose();
  };
  const targetAt = (x: number, y: number) => {
    const viewport = root.current
      ?.querySelector<HTMLElement>("[data-birdy-list]")
      ?.getBoundingClientRect();
    if (
      !viewport ||
      y < viewport.top ||
      y > viewport.bottom ||
      x < viewport.left ||
      x > viewport.right
    )
      return null;
    const row = Array.from(
      root.current?.querySelectorAll<HTMLElement>("[data-birdy-row]") ?? [],
    ).find((element) => {
      const rect = element.getBoundingClientRect();
      return y >= rect.top && y <= rect.bottom;
    });
    const model = results.find((item) => item.key === row?.dataset.birdyRow);
    if (!row || !model || model.disabled) return null;
    const track = row.querySelector<HTMLElement>("[data-birdy-track]")?.getBoundingClientRect();
    const index =
      track && x >= track.left
        ? birdyLevelAtX(x, track.left, track.width, model.levels.length)
        : levelIndex(model);
    return { model, index };
  };
  const move = useEffectEvent((event: PointerEvent) => {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const hit = targetAt(event.clientX, event.clientY);
    if (hit) {
      setHighlight(hit.model.key);
      setPreview({ key: hit.model.key, index: hit.index });
    }
  });
  const release = useEffectEvent((event: PointerEvent) => {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    setRowGesture(null);
    props.onGestureEnd();
    const moved = Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 6;
    if (!moved && !gesture.fromRow) {
      searchInputRef.current?.focus();
      return;
    }
    const hit = targetAt(event.clientX, event.clientY);
    if (hit) commit(hit.model, hit.index);
    else props.onClose();
  });
  const cancel = useEffectEvent(() => props.onClose());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens outside the popup for the held pointer, and removes listeners on close
  useEffect(() => {
    if (!gesture) return;
    const onMove = (event: PointerEvent) => move(event);
    const onUp = (event: PointerEvent) => release(event);
    const onCancel = () => cancel();
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onCancel);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
    };
  }, [gesture]);

  return (
    <div
      ref={root}
      data-model-picker-content
      data-birdy-picker
      className="flex w-104 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl bg-popover/95 p-2 text-popover-foreground"
    >
      <div className="flex items-center justify-between gap-2">
        {canFilterNatbox || canFilterAnyModel ? (
          <NatboxModelFilter
            source={sourceFilter}
            canFilterNatbox={canFilterNatbox}
            canFilterAnyModel={canFilterAnyModel}
            onSelect={(value) => {
              modelSourceFilter.select(value);
              setQuery("");
              setPreview(null);
            }}
          />
        ) : (
          <span />
        )}
        <Button
          size="micro"
          variant="ghost"
          onClick={props.onAdvanced}
          title={gt("More options")}
          aria-label={gt("More options")}
        >
          ···
        </Button>
      </div>
      <div
        data-birdy-list
        role="listbox"
        aria-label={gt("Models")}
        className="my-2 max-h-64 min-h-20 overflow-y-auto overscroll-contain"
      >
        {results.length === 0 && (
          <p className="px-3 py-6 text-xs text-muted-foreground">
            <T>No models found</T>
          </p>
        )}
        {results.map((model) => {
          const index = levelIndex(model);
          const selected = activeKey === model.key;
          return (
            <div
              key={model.key}
              data-birdy-row={model.key}
              role="option"
              aria-selected={selected}
              aria-disabled={Boolean(model.disabled)}
              aria-label={model.disabled ? `${model.name}: ${model.disabled}` : model.name}
              className={cn(
                "group flex min-h-10 select-none items-center gap-3 rounded-lg px-2 transition-colors",
                selected && "bg-accent/50",
                model.disabled && "opacity-40",
              )}
              onPointerEnter={() => setHighlight(model.key)}
              onPointerDown={(event) => {
                if (event.button !== 0 || event.pointerType === "touch" || model.disabled) return;
                event.preventDefault();
                setRowGesture({
                  pointerId: event.pointerId,
                  x: event.clientX,
                  y: event.clientY,
                  fromRow: true,
                });
              }}
            >
              <button
                type="button"
                disabled={Boolean(model.disabled)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                onClick={(event) => {
                  if (
                    event.detail === 0 ||
                    (event.nativeEvent instanceof PointerEvent &&
                      event.nativeEvent.pointerType === "touch")
                  )
                    commit(model);
                }}
              >
                <ProviderInstanceIcon
                  driverKind={model.entry.driverKind}
                  displayName={model.entry.displayName}
                  className="size-3.5 shrink-0"
                  iconClassName="size-3.5"
                />
                <span className="truncate">
                  {getTriggerDisplayModelName(model, model.entry.driverKind)}
                </span>
              </button>
              {model.levels.length > 0 ? (
                <div
                  className={cn(
                    "flex w-44 shrink-0 items-center gap-2 transition-opacity",
                    !selected && "opacity-30 group-hover:opacity-100 focus-within:opacity-100",
                  )}
                >
                  <div
                    data-birdy-track
                    data-effort-at-max={
                      model.levels.length > 1 && index === model.levels.length - 1 ? "" : undefined
                    }
                    className="relative flex h-6 w-26 shrink-0 items-center justify-between"
                  >
                    <span className="absolute inset-x-0 h-px bg-muted-foreground/40" />
                    {model.levels.map((level, i) => (
                      <span
                        key={String(level.option?.value)}
                        className={cn(
                          "z-1 size-1 rounded-full bg-muted-foreground/50",
                          i === index && "size-2 bg-foreground",
                        )}
                      />
                    ))}
                    <input
                      type="range"
                      min={0}
                      max={model.levels.length - 1}
                      step={1}
                      value={index}
                      disabled={Boolean(model.disabled)}
                      aria-label={gt("Reasoning for {model}", { model: model.name })}
                      aria-valuetext={model.levels[index]?.label}
                      className="absolute inset-0 z-2 h-full w-full cursor-ew-resize opacity-0"
                      onChange={(event) =>
                        setPreview({ key: model.key, index: Number(event.target.value) })
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          commit(model);
                        }
                      }}
                      onPointerUp={(event) => {
                        if (event.pointerType === "touch")
                          commit(
                            model,
                            birdyLevelAtX(
                              event.clientX,
                              event.currentTarget.getBoundingClientRect().left,
                              event.currentTarget.getBoundingClientRect().width,
                              model.levels.length,
                            ),
                          );
                      }}
                    />
                  </div>
                  <span className="min-w-0 truncate text-3xs text-muted-foreground">
                    {model.levels[index]?.label}
                  </span>
                </div>
              ) : (
                <span className="w-44 text-3xs text-muted-foreground">
                  <T>Default</T>
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-1 border-t border-border/40 pt-2">
        <div className="min-w-0 flex-1">
          <Input
            ref={searchInputRef}
            value={query}
            placeholder={gt("Model and level, e.g. opus high")}
            onChange={(event) => {
              setQuery(event.target.value);
              setPreview(null);
              setHighlight(null);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              const model = results.find((item) => item.key === activeKey);
              if (event.key === "Enter" && model) {
                event.preventDefault();
                commit(model);
              }
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const index = results.findIndex((item) => item.key === activeKey);
                const next =
                  results[
                    (index + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length
                  ];
                if (next) {
                  setHighlight(next.key);
                  const row = Array.from(
                    root.current?.querySelectorAll<HTMLElement>("[data-birdy-row]") ?? [],
                  ).find((element) => element.dataset.birdyRow === next.key);
                  row?.scrollIntoView({ block: "nearest" });
                }
              }
            }}
          />
        </div>
        {!isSourceFiltered &&
          entries.map((entry) => (
            <Button
              key={entry.instanceId}
              size="icon-xs"
              variant={instance === entry.instanceId ? "secondary" : "ghost"}
              aria-label={entry.displayName}
              title={entry.displayName}
              aria-pressed={instance === entry.instanceId}
              onClick={() => {
                setInstance(entry.instanceId);
                setQuery("");
                setPreview(null);
                setHighlight(null);
                searchInputRef.current?.focus();
              }}
            >
              <ProviderInstanceIcon
                driverKind={entry.driverKind}
                displayName={entry.displayName}
                className="size-3.5"
                iconClassName="size-3.5"
              />
            </Button>
          ))}
      </div>
    </div>
  );
}
