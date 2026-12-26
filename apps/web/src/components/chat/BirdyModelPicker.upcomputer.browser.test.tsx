import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import { act, render } from "../../../test/render";
import { deriveProviderInstanceEntries } from "../../providerInstances";
import { ProviderModelPicker } from "./ProviderModelPicker";

const instanceId = ProviderInstanceId.make("opencode");
const models = [
  {
    slug: "openai/gpt-6",
    name: "Astra 6",
    isCustom: false,
    capabilities: {
      optionDescriptors: [
        {
          id: "variant",
          label: "Reasoning",
          type: "select" as const,
          currentValue: "low",
          options: [
            { id: "low", label: "Low" },
            { id: "high", label: "High" },
            { id: "xhigh", label: "Extra High" },
          ],
        },
      ],
    },
  },
  {
    slug: "natbox/gpt-6-sol",
    name: "Sol 6",
    isCustom: false,
  },
  {
    slug: "anymodel/nova",
    name: "Any Nova",
    isCustom: false,
    capabilities: {
      optionDescriptors: [
        {
          id: "effort",
          label: "Reasoning",
          type: "select" as const,
          currentValue: "low",
          options: [
            { id: "low", label: "Low" },
            { id: "high", label: "High" },
          ],
        },
      ],
    },
  },
  {
    slug: "other/opus",
    name: "Opus 5.5",
    isCustom: false,
    capabilities: {
      optionDescriptors: [
        {
          id: "effort",
          label: "Reasoning",
          type: "select" as const,
          currentValue: "low",
          options: [
            { id: "low", label: "Low" },
            { id: "high", label: "High" },
          ],
        },
      ],
    },
  },
];
const entries = deriveProviderInstanceEntries([
  {
    instanceId,
    driver: ProviderDriverKind.make("opencode"),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt: "2026-01-01T00:00:00.000Z",
    models,
    slashCommands: [],
    skills: [],
  },
]);
function Picker({
  onSelect = vi.fn(),
}: {
  onSelect?: (
    instanceId: ProviderInstanceId,
    model: string,
    options: readonly { id: string; value: string | boolean }[],
  ) => void;
}) {
  return (
    <ProviderModelPicker
      environmentId={null}
      activeInstanceId={instanceId}
      model="openai/gpt-6"
      isComposerOwned
      showOrchestration
      lockedProvider={null}
      instanceEntries={entries}
      modelOptionsByInstance={new Map([[instanceId, models]])}
      triggerAriaLabel="Choose model"
      onInstanceModelChange={vi.fn()}
      onInstanceModelOptionsChange={onSelect}
    />
  );
}

it("commits the searched model and its supported effort in a single selection", async () => {
  localStorage.removeItem("upcomputer.model-picker.source.v1:local");
  localStorage.removeItem("upcomputer.model-picker.natbox.v1:local");
  const onSelect = vi.fn();
  await using screen = await render(<Picker onSelect={onSelect} />);
  await screen.getByRole("button", { name: "Choose model", exact: true }).click();
  await page.getByPlaceholder("Model and level, e.g. opus high").fill("opus high");
  await userEvent.keyboard("{Enter}");
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(instanceId, "other/opus", [
    { id: "effort", value: "high" },
  ]);
  await expect
    .element(page.getByPlaceholder("Model and level, e.g. opus high"))
    .not.toBeInTheDocument();
});

it("drags from the trigger to a model's last effort and commits only on release", async () => {
  const onSelect = vi.fn();
  await using screen = await render(<Picker onSelect={onSelect} />);
  const trigger = screen.container.querySelector<HTMLElement>("[data-chat-provider-model-picker]")!;
  const bounds = trigger.getBoundingClientRect();
  await act(() => {
    trigger.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        buttons: 1,
        pointerId: 7,
        pointerType: "mouse",
        clientX: bounds.x + 10,
        clientY: bounds.y + 10,
      }),
    );
  });
  await expect.element(page.getByPlaceholder("Model and level, e.g. opus high")).toBeVisible();
  const track = document
    .querySelector<HTMLElement>('[data-birdy-row="opencode:openai/gpt-6"] [data-birdy-track]')!
    .getBoundingClientRect();
  await act(() => {
    document.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        buttons: 1,
        pointerId: 7,
        pointerType: "mouse",
        clientX: track.right - 1,
        clientY: track.y + track.height / 2,
      }),
    );
  });
  expect(onSelect).not.toHaveBeenCalled();
  await act(() => {
    document.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        button: 0,
        pointerId: 7,
        pointerType: "mouse",
        clientX: track.right - 1,
        clientY: track.y + track.height / 2,
      }),
    );
  });
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(instanceId, "openai/gpt-6", [
    { id: "variant", value: "xhigh" },
  ]);
});

it("keeps source filters, searches inside AnyModel and cancels with Escape", async () => {
  const key = "upcomputer.model-picker.source.v1:local";
  localStorage.removeItem(key);
  localStorage.removeItem("upcomputer.model-picker.natbox.v1:local");
  const onSelect = vi.fn();
  await using screen = await render(<Picker onSelect={onSelect} />);
  await screen.getByRole("button", { name: "Choose model", exact: true }).click();
  await page.getByRole("button", { name: "Natbox only", exact: true }).click();
  await expect
    .element(page.getByRole("option", { name: "Opus 5.5", exact: true }))
    .not.toBeInTheDocument();
  await expect.element(page.getByRole("option", { name: "Sol 6", exact: true })).toBeVisible();
  await act(() => {
    document.querySelector<HTMLInputElement>('input[aria-label="Reasoning for Astra 6"]')!.focus();
  });
  await userEvent.keyboard("{ArrowRight}{Enter}");
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(instanceId, "openai/gpt-6", [
    { id: "variant", value: "high" },
  ]);
  // Reopen to verify persistence and search within the other source.
  await screen.getByRole("button", { name: "Choose model", exact: true }).click();
  onSelect.mockClear();
  await expect
    .element(page.getByRole("button", { name: "Natbox only", exact: true }))
    .toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "AnyModel only", exact: true }).click();
  await page.getByPlaceholder("Model and level, e.g. opus high").fill("nova high");
  await userEvent.keyboard("{Enter}");
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(instanceId, "anymodel/nova", [
    { id: "effort", value: "high" },
  ]);
  await screen.getByRole("button", { name: "Choose model", exact: true }).click();
  onSelect.mockClear();
  await userEvent.keyboard("{Escape}");
  expect(onSelect).not.toHaveBeenCalled();
  localStorage.removeItem(key);
  localStorage.removeItem("upcomputer.model-picker.natbox.v1:local");
});

it("opens advanced controls and does not commit a drag released outside", async () => {
  const onSelect = vi.fn();
  await using screen = await render(<Picker onSelect={onSelect} />);
  await screen.getByRole("button", { name: "Choose model", exact: true }).click();
  await act(async () => {
    await Promise.all(
      document.getAnimations().map((animation) => animation.finished.catch(() => {})),
    );
  });
  await page.screenshot({ path: "birdy-menu-test.png" });
  await page.getByRole("button", { name: "More options", exact: true }).click();
  await expect.element(page.getByPlaceholder("Search models...")).toBeVisible();
  await userEvent.keyboard("{Escape}");
  const trigger = screen.container.querySelector<HTMLElement>("[data-chat-provider-model-picker]")!;
  const bounds = trigger.getBoundingClientRect();
  await act(() => {
    trigger.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        buttons: 1,
        pointerId: 9,
        pointerType: "mouse",
        clientX: bounds.x + 10,
        clientY: bounds.y + 10,
      }),
    );
  });
  await expect.element(page.getByPlaceholder("Model and level, e.g. opus high")).toBeVisible();
  await act(() => {
    document.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        pointerId: 9,
        pointerType: "mouse",
        clientX: 0,
        clientY: 0,
      }),
    );
  });
  expect(onSelect).not.toHaveBeenCalled();
});
