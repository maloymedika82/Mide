import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import { render } from "../../../test/render";
import { deriveProviderInstanceEntries } from "../../providerInstances";
import { ProviderModelPicker } from "./ProviderModelPicker";

it("filters Natbox, searches inside it, remembers the choice and restores all models", async () => {
  const key = "upcomputer.model-picker.natbox.v1:local";
  localStorage.removeItem(key);
  const instanceId = ProviderInstanceId.make("opencode");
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
      models: [],
      slashCommands: [],
      skills: [],
    },
  ]);
  const options = new Map([
    [
      instanceId,
      [
        { slug: "openai/gpt-6", name: "Natbox Astra" },
        { slug: "openai/gpt-6-sol", name: "Natbox Sol", isLegacy: true },
        { slug: "anymodel/gpt-6", name: "Other Astra" },
      ],
    ],
  ]);
  try {
    await using screen = await render(
      <ProviderModelPicker
        environmentId={null}
        activeInstanceId={instanceId}
        model="anymodel/gpt-6"
        lockedProvider={null}
        instanceEntries={entries}
        modelOptionsByInstance={options}
        triggerAriaLabel="Choose model"
        onInstanceModelChange={() => {}}
      />,
    );
    await screen.getByRole("button", { name: "Choose model", exact: true }).click();
    await page.getByRole("button", { name: "Natbox only", exact: true }).click();
    await expect.element(page.getByRole("option", { name: /Natbox Astra/ })).toBeVisible();
    await expect.element(page.getByRole("option", { name: /Natbox Sol/ })).toBeVisible();
    await expect.element(page.getByRole("option", { name: /Other Astra/ })).not.toBeInTheDocument();
    await page.getByPlaceholder("Search models...").fill("Sol");
    await expect.element(page.getByRole("option", { name: /Natbox Sol/ })).toBeVisible();
    await expect
      .element(page.getByRole("option", { name: /Natbox Astra/ }))
      .not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await screen.getByRole("button", { name: "Choose model", exact: true }).click();
    await expect
      .element(page.getByRole("button", { name: "Natbox only", exact: true }))
      .toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "All APIs", exact: true }).click();
    await expect.element(page.getByRole("option", { name: /Other Astra/ })).toBeVisible();
    expect(localStorage.getItem(key)).toBe("false");
  } finally {
    localStorage.removeItem(key);
  }
});
