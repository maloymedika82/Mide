import {
  resolveProviderInstanceEnabled,
  type ProviderInstanceConfig,
  type ProviderInstanceId,
  type ServerProvider,
} from "@t3tools/contracts";

import { readCodexSetupMode } from "./CodexSetupSection.logic";

export interface CodexAccount {
  readonly instanceId: ProviderInstanceId;
  readonly name: string;
  readonly email: string | null;
  readonly authenticated: boolean;
  readonly enabled: boolean;
  readonly mode: "managed" | "existing";
  readonly isDefaultInstance: boolean;
  readonly removable: boolean;
}

/**
 * One ChatGPT account per Codex instance: the provider snapshot carries the
 * sign-in state, the saved settings carry the name and setup mode. The
 * default instance is listed first and cannot be removed, mirroring the
 * provider list.
 */
export function codexAccountsFromProviders(input: {
  readonly providers: ReadonlyArray<ServerProvider> | null;
  readonly instances: Readonly<Record<string, ProviderInstanceConfig>>;
  readonly defaultInstanceId: ProviderInstanceId;
}): ReadonlyArray<CodexAccount> {
  if (input.providers === null) return [];
  const accounts: CodexAccount[] = [];
  for (const provider of input.providers) {
    if (provider.driver !== "codex") continue;
    const explicit = input.instances[provider.instanceId];
    const email = provider.auth.email?.trim() ? provider.auth.email.trim() : null;
    accounts.push({
      instanceId: provider.instanceId,
      name: explicit?.displayName?.trim() || provider.displayName?.trim() || "Codex",
      email,
      authenticated: provider.auth.status === "authenticated",
      enabled: explicit ? resolveProviderInstanceEnabled(explicit) : true,
      mode: readCodexSetupMode(explicit?.config),
      isDefaultInstance: provider.instanceId === input.defaultInstanceId,
      removable: explicit !== undefined && provider.instanceId !== input.defaultInstanceId,
    });
  }
  return accounts.sort(
    (left, right) =>
      Number(right.isDefaultInstance) - Number(left.isDefaultInstance) ||
      left.name.localeCompare(right.name),
  );
}
