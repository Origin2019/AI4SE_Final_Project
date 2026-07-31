export type RepairStatus = 'pending' | 'running' | 'completed' | 'failed';

export type ActionType = 'read' | 'write' | 'command' | 'test';

export type GovernanceRuleType = 'command_blacklist' | 'file_protection' | 'retry_limit';

export type GovernanceAction = 'block' | 'require_approval' | 'allow';

export interface RepairTask {
  id: string;
  description: string;
  status: RepairStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateRepairTask {
  description: string;
}

export interface RepairAction {
  id: string;
  taskId: string;
  type: ActionType;
  payload: Record<string, unknown>;
  result: Record<string, unknown>;
  timestamp: Date;
}

export interface CreateRepairAction {
  taskId: string;
  type: ActionType;
  payload: Record<string, unknown>;
}

export interface GovernanceRule {
  id: string;
  type: GovernanceRuleType;
  pattern: string;
  action: GovernanceAction;
}

export interface CreateGovernanceRule {
  type: GovernanceRuleType;
  pattern: string;
  action: GovernanceAction;
}

export interface HITLRequest {
  actionId: string;
  actionType: 'command' | 'write' | 'delete' | 'other';
  description: string;
  command?: string;
  filePath?: string;
  details: Record<string, unknown>;
}

export interface HITLResponse {
  approved: boolean;
  reason?: string;
  timestamp: Date;
}

export interface HITLModule {
  requestApproval(request: HITLRequest): Promise<HITLResponse>;
  getPendingRequests(): HITLRequest[];
  cancelRequest(actionId: string): void;
}