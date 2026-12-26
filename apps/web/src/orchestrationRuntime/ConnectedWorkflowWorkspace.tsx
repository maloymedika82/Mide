import type { EnvironmentId, ProjectId, ServerProvider, ThreadId } from "@t3tools/contracts";
import { ORCHESTRATION_WORKFLOW_METHODS } from "@t3tools/contracts/orchestrationWorkflow";
import { useState } from "react";
import type { OrchestrationPreset } from "../orchestrationPreset";
import { useExperimentalFeatureRpcPermission } from "../product/FeatureRpc";
import { WorkflowController } from "./controller";
import { workflowModelChoices } from "./modelChoices";
import { workflowTransportForEnvironment } from "./rpc/transport";
import { WorkflowWorkspace } from "./WorkflowWorkspace";

export interface ConnectedWorkflowWorkspaceProps {
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly sourceThreadId?: ThreadId;
  readonly preset?: OrchestrationPreset | null;
  readonly onOpenThread: (threadId: ThreadId) => void;
}

export function ConnectedWorkflowWorkspace(props: ConnectedWorkflowWorkspaceProps) {
  return (
    <EnvironmentWorkflowWorkspace key={`${props.environmentId}:${props.projectId}`} {...props} />
  );
}

function EnvironmentWorkflowWorkspace(props: ConnectedWorkflowWorkspaceProps) {
  const [controller] = useState(
    () =>
      new WorkflowController(workflowTransportForEnvironment(props.environmentId), props.projectId),
  );
  const permission = useExperimentalFeatureRpcPermission(
    props.environmentId,
    ORCHESTRATION_WORKFLOW_METHODS.start,
  );
  return (
    <WorkflowWorkspace
      controller={controller}
      models={workflowModelChoices(props.providers)}
      canOperate={permission}
      onOpenThread={props.onOpenThread}
      {...(props.sourceThreadId === undefined ? {} : { sourceThreadId: props.sourceThreadId })}
      {...(props.preset === undefined ? {} : { preset: props.preset })}
    />
  );
}
