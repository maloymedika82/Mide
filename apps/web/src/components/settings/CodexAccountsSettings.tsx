import { useAtomValue } from "@effect/atom-react";
import {
  isAtomCommandInterrupted,
  settlePromise,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  AuthProvidersManageScope,
  ProviderDriverKind,
  defaultInstanceIdForDriver,
  type EnvironmentId,
  type ProviderInstanceId,
} from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { msg, T, useGT } from "gt-react";
import { useState } from "react";

import {
  useEnvironmentSettings,
  usePersistEnvironmentProviderInstanceMutation,
} from "../../hooks/useSettings";
import { m as resolveNow } from "../../i18n/messages";
import { ensureLocalApi } from "../../localApi";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { Button } from "../ui/button";
import { toastManager } from "../ui/toast";
import { codexAccountsFromProviders } from "./CodexAccountsSettings.logic";
import { AddManagedCodexAccountDialog } from "./CodexSetupSection";
import { MultipleAccountsNote } from "./MultipleAccountsNote";
import { RedactedSensitiveText } from "./RedactedSensitiveText";
import { SettingsPageContainer, SettingsRow, SettingsSection } from "./settingsLayout";

const CODEX_DRIVER = ProviderDriverKind.make("codex");

async function confirmAccountRemoval(question: string): Promise<boolean> {
  const message = `${question}\n${resolveNow(msg("Its saved settings, including any custom binary path, will be removed."))}`;
  const confirmed = await settlePromise(() =>
    ensureLocalApi().dialogs.confirm(message, { variant: "destructive" }),
  );
  return confirmed._tag === "Success" && confirmed.value;
}

export function CodexAccountsSettings({
  environmentId,
}: {
  readonly environmentId: EnvironmentId;
}) {
  const gt = useGT();
  const navigate = useNavigate();
  const providers = useAtomValue(serverEnvironment.providersValueAtom(environmentId));
  const settings = useEnvironmentSettings(environmentId);
  const canManageProviders = useEnvironmentScope(environmentId, AuthProvidersManageScope);
  const persistProviderInstance = usePersistEnvironmentProviderInstanceMutation(environmentId);
  const [addOpen, setAddOpen] = useState(false);
  const [removingId, setRemovingId] = useState<ProviderInstanceId | null>(null);

  const accounts = codexAccountsFromProviders({
    providers,
    instances: settings.providerInstances,
    defaultInstanceId: defaultInstanceIdForDriver(CODEX_DRIVER),
  });

  const removeAccount = async (instanceId: ProviderInstanceId, name: string) => {
    if (!canManageProviders || removingId !== null) return;
    const confirmed = await confirmAccountRemoval(gt("Remove the {name} Codex account?", { name }));
    if (!confirmed) return;
    setRemovingId(instanceId);
    const result = await persistProviderInstance({ operation: "remove", instanceId });
    setRemovingId(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: gt("Could not remove the account"),
        description:
          error instanceof Error
            ? (thrownErrorMessage(error, resolveNow) ?? error.message)
            : gt("The settings update failed."),
      });
    }
  };

  return (
    <SettingsPageContainer>
      <SettingsSection
        title={gt("Codex accounts")}
        headerAction={
          <Button size="sm" disabled={!canManageProviders} onClick={() => setAddOpen(true)}>
            <T>Add account</T>
          </Button>
        }
      >
        {accounts.length === 0 ? (
          <SettingsRow
            title={gt("Codex accounts")}
            description={gt("No Codex accounts yet. Add one to sign in with ChatGPT.")}
          />
        ) : (
          accounts.map((account) => (
            <SettingsRow
              key={account.instanceId}
              title={account.name}
              description={
                <>
                  {account.authenticated ? (
                    account.email ? (
                      <>
                        <T>Signed in as</T>{" "}
                        <RedactedSensitiveText
                          value={account.email}
                          ariaLabel={gt("Toggle account email visibility")}
                          revealTooltip={gt("Click to reveal email")}
                          hideTooltip={gt("Click to hide email")}
                        />
                      </>
                    ) : (
                      <T>Signed in with ChatGPT.</T>
                    )
                  ) : (
                    <T>Not signed in.</T>
                  )}
                  {" · "}
                  {account.mode === "managed" ? <T>Managed runtime</T> : <T>Existing Codex CLI</T>}
                  {account.isDefaultInstance ? (
                    <>
                      {" · "}
                      <T>Default instance</T>
                    </>
                  ) : null}
                  {!account.enabled ? (
                    <>
                      {" · "}
                      <T>Disabled</T>
                    </>
                  ) : null}
                </>
              }
              control={
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void navigate({
                        to: "/settings/providers",
                        search: { instanceId: account.instanceId },
                      })
                    }
                  >
                    <T>Provider settings</T>
                  </Button>
                  {account.removable ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!canManageProviders || removingId !== null}
                      onClick={() => void removeAccount(account.instanceId, account.name)}
                    >
                      {removingId === account.instanceId ? <T>Removing…</T> : <T>Remove</T>}
                    </Button>
                  ) : null}
                </div>
              }
            />
          ))
        )}
      </SettingsSection>
      <MultipleAccountsNote environmentId={environmentId} driver={CODEX_DRIVER} />
      {addOpen ? (
        <AddManagedCodexAccountDialog
          environmentId={environmentId}
          onClose={() => setAddOpen(false)}
        />
      ) : null}
    </SettingsPageContainer>
  );
}
