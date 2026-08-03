import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createSandbox } from '../src/web/sandbox';

describe('Task 36: sandbox', () => {
  let workRoot: string;
  let templateDir: string;

  beforeEach(() => {
    workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sandbox-work-'));
    templateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sandbox-tpl-'));
    fs.mkdirSync(path.join(templateDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(templateDir, 'package.json'), '{}');
    fs.writeFileSync(path.join(templateDir, 'src', 'app.js'), 'module.exports = 1;');
  });

  afterEach(() => {
    try { fs.rmSync(workRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    try { fs.rmSync(templateDir, { recursive: true, force: true }); } catch { /* ignore */ }
  });

  it('应复制模板内容到沙箱目录', async () => {
    const sb = await createSandbox(templateDir, workRoot);
    expect(fs.existsSync(path.join(sb.path, 'package.json'))).toBe(true);
    expect(fs.existsSync(path.join(sb.path, 'src', 'app.js'))).toBe(true);
    expect(fs.readFileSync(path.join(sb.path, 'src', 'app.js'), 'utf-8')).toBe('module.exports = 1;');
    expect(sb.path.startsWith(workRoot)).toBe(true);
    await sb.cleanup();
  });

  it('cleanup 应删除沙箱目录', async () => {
    const sb = await createSandbox(templateDir, workRoot);
    expect(fs.existsSync(sb.path)).toBe(true);
    await sb.cleanup();
    expect(fs.existsSync(sb.path)).toBe(false);
  });

  it('模板不存在的目录应报错且不残留', async () => {
    await expect(createSandbox(path.join(templateDir, 'nope'), workRoot)).rejects.toThrow();
    const leftovers = fs.readdirSync(workRoot).filter((n) => n.startsWith('coding-agent-web-'));
    expect(leftovers).toHaveLength(0);
  });

  it('模板内容修改不影响原模板', async () => {
    const sb = await createSandbox(templateDir, workRoot);
    fs.writeFileSync(path.join(sb.path, 'src', 'app.js'), 'changed');
    expect(fs.readFileSync(path.join(templateDir, 'src', 'app.js'), 'utf-8')).toBe('module.exports = 1;');
    await sb.cleanup();
  });
});