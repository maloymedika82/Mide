import { createFileRoute } from "@tanstack/react-router";
import { EnvironmentId } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { CodexAccountsSettings } from "../components/settings/CodexAccountsSettings";
import { useSettingsScope } from "../components/settings/SettingsScopeContext";

function SettingsCodexAccountsRoute() {
  const { environment, scope } = useSettingsScope();
  const gt = useGT();
  if (!environment) {
    return (
      <p className="p-8 text-sm text-muted-foreground">
        {scope.kind === "environment"
          ? gt("Reconnect {label} to set up its Codex accounts.", { label: scope.label })
          : gt("Connect an environment to set up its Codex accounts.")}
      </p>
    );
  }
  return <CodexAccountsSettings environmentId={environment.environmentId} />;
}

export const Route = createFileRoute("/_chat/settings/codex-accounts")({
  validateSearch: (raw: Record<string, unknown>) =>
    typeof raw.environmentId === "string" && raw.environmentId.trim()
      ? { environmentId: EnvironmentId.make(raw.environmentId) }
      : {},
  component: SettingsCodexAccountsRoute,
});
