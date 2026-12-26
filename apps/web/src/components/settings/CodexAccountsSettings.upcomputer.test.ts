import {
  ProviderDriverKind,
  ProviderInstanceId,
  type ProviderInstanceConfig,
  type ServerProvider,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { codexAccountsFromProviders } from "./CodexAccountsSettings.logic";

const defaultId = ProviderInstanceId.make("codex");
const workId = ProviderInstanceId.make("codex_work");

function provider(input: {
  instanceId: string;
  driver?: string;
  displayName?: string;
  email?: string;
  authenticated?: boolean;
}): ServerProvider {
  return {
    instanceId: ProviderInstanceId.make(input.instanceId),
    driver: ProviderDriverKind.make(input.driver ?? "codex"),
    ...(input.displayName ? { displayName: input.displayName } : {}),
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth:
      input.authenticated === false
        ? { status: "unauthenticated" }
        : {
            status: "authenticated",
            ...(input.email ? { email: input.email } : {}),
          },
    checkedAt: "2026-01-01T00:00:00.000Z",
    models: [],
    slashCommands: [],
    skills: [],
  };
}

function instance(input: {
  displayName?: string;
  enabled?: boolean;
  setupMode?: string;
}): ProviderInstanceConfig {
  return {
    driver: ProviderDriverKind.make("codex"),
    ...(input.displayName ? { displayName: input.displayName } : {}),
    enabled: input.enabled ?? true,
    config: { setupMode: input.setupMode ?? "existing" },
  };
}

describe("codexAccountsFromProviders", () => {
  it("returns no accounts while providers are loading", () => {
    expect(
      codexAccountsFromProviders({
        providers: null,
        instances: {},
        defaultInstanceId: defaultId,
      }),
    ).toEqual([]);
  });

  it("lists Codex accounts with the default instance first", () => {
    const accounts = codexAccountsFromProviders({
      providers: [
        provider({ instanceId: "codex_work", email: "work@example.com" }),
        provider({ instanceId: "claudeAgent", driver: "claudeAgent" }),
        provider({ instanceId: "codex", email: "me@example.com" }),
      ],
      instances: {
        [defaultId]: instance({ setupMode: "existing" }),
        [workId]: instance({ displayName: "ChatGPT - Work", setupMode: "managed" }),
      },
      defaultInstanceId: defaultId,
    });

    expect(accounts).toHaveLength(2);
    expect(accounts[0]).toMatchObject({
      instanceId: defaultId,
      name: "Codex",
      email: "me@example.com",
      authenticated: true,
      mode: "existing",
      isDefaultInstance: true,
      removable: false,
    });
    expect(accounts[1]).toMatchObject({
      instanceId: workId,
      name: "ChatGPT - Work",
      email: "work@example.com",
      mode: "managed",
      isDefaultInstance: false,
      removable: true,
    });
  });

  it("falls back to the provider name for the implicit default instance", () => {
    const accounts = codexAccountsFromProviders({
      providers: [provider({ instanceId: "codex", displayName: "Codex", authenticated: false })],
      instances: {},
      defaultInstanceId: defaultId,
    });

    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({
      name: "Codex",
      email: null,
      authenticated: false,
      enabled: true,
      mode: "existing",
      removable: false,
    });
  });

  it("reports a disabled saved instance as disabled", () => {
    const accounts = codexAccountsFromProviders({
      providers: [provider({ instanceId: "codex_work" })],
      instances: {
        [workId]: instance({ displayName: "ChatGPT - Work", enabled: false, setupMode: "managed" }),
      },
      defaultInstanceId: defaultId,
    });

    expect(accounts[0]?.enabled).toBe(false);
    expect(accounts[0]?.removable).toBe(true);
  });
});
