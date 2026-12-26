import type { ServerProvider } from "@t3tools/contracts";
import type { WorkflowModelChoice } from "./WorkflowWorkspace";

export function workflowModelChoices(
  providers: ReadonlyArray<ServerProvider>,
): ReadonlyArray<WorkflowModelChoice> {
  return providers
    .filter((provider) => provider.enabled && provider.installed)
    .flatMap((provider) =>
      provider.models.map((model) => ({
        key: JSON.stringify([provider.instanceId, model.slug]),
        label: `${provider.displayName ?? provider.driver}: ${model.name}`,
        selection: { instanceId: provider.instanceId, model: model.slug },
      })),
    );
}
