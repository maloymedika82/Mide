import type { ProviderOptionDescriptor, ProviderOptionSelection } from "@t3tools/contracts";
import {
  isReasoningControl,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";

export type BirdyLevel = { label: string; option?: ProviderOptionSelection };

export function birdyLevels(
  descriptors: ReadonlyArray<ProviderOptionDescriptor>,
  off: string,
  on: string,
): BirdyLevel[] {
  const descriptor = descriptors.find(isReasoningControl);
  if (!descriptor) return [];
  if (descriptor.type === "boolean")
    return [
      { label: off, option: { id: descriptor.id, value: false } },
      { label: on, option: { id: descriptor.id, value: true } },
    ];
  return selectableProviderOptionChoices(descriptor).map((choice) => ({
    label: choice.label,
    option: { id: descriptor.id, value: choice.id },
  }));
}

export function birdyLevelAtX(x: number, left: number, width: number, count: number): number {
  if (count <= 1 || width <= 0) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(((x - left) / width) * (count - 1))));
}

export function birdySearch(query: string, levels: readonly BirdyLevel[]) {
  const value = query.trim().toLowerCase();
  const matches = levels
    .flatMap((level, index) => {
      const aliases = [
        level.label.toLowerCase(),
        String(level.option?.value ?? "").toLowerCase(),
      ].filter(Boolean);
      return aliases.flatMap((alias) =>
        value.endsWith(` ${alias}`)
          ? [{ query: value.slice(0, -alias.length).trim(), level: index, length: alias.length }]
          : [],
      );
    })
    .sort((a, b) => b.length - a.length);
  return matches[0] ?? { query: value, level: null };
}

export type BirdyGesture = { pointerId: number; x: number; y: number; fromRow?: boolean };
