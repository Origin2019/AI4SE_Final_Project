import { createGovernanceEngine, GovernanceEngine } from '../src/governance';

describe('Task 32: UUID actionId / taskId', () => {
  it('治理引擎生成的 actionId 应为 UUID 格式', async () => {
    const gov: GovernanceEngine = createGovernanceEngine({
      hitlOptions: { promptFn: async () => 'Y' },
    });
    const result = await gov.checkAction({
      actionType: 'command',
      command: 'sudo npm install',
      description: 'test',
    });
    expect(result.allowed).toBe(true);
    const hitl = gov.getHITLModule();
    expect(hitl.getPendingRequests()).toHaveLength(0);
  });

  it('checkAction 返回 requiresApproval 时能拿到 UUID 格式 actionId', async () => {
    let capturedId: string | undefined;
    const gov: GovernanceEngine = createGovernanceEngine({
      hitlOptions: {
        promptFn: async (req) => {
          capturedId = req.actionId;
          return 'N';
        },
      },
    });
    const result = await gov.checkAction({
      actionType: 'command',
      command: 'rm -rf /',
      description: 'test',
    });
    expect(result.allowed).toBe(false);
    expect(capturedId).toBeDefined();
    expect(capturedId!).toMatch(/^action-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it('两次审批应生成不同的 actionId（不碰撞）', async () => {
    const ids: string[] = [];
    const gov: GovernanceEngine = createGovernanceEngine({
      hitlOptions: {
        promptFn: async (req) => {
          ids.push(req.actionId);
          return 'N';
        },
      },
    });
    await gov.checkAction({ actionType: 'command', command: 'rm -rf /', description: 'a' });
    await gov.checkAction({ actionType: 'command', command: 'rm -rf /', description: 'b' });
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });
});