本次项目围绕"Brainstorming → SPEC（含冷启动验证）→ 30-Task PLAN → 收尾修补"的完整流程展开。方法论整体收益大于成本，但仍存在不可忽略的问题。

Brainstorming 阶段效果显著，SPEC\_PROCESS 记录了五次关键认知修正，均由 AI 提问直接推动。TDD 的 RED→GREEN 纪律确实抓到了真实 bug。writing-plans 和 executing-plans 的拆分使 30 个 Task 支撑 subagent 独立完成大部分工作。

形式大于实质的情况同样存在。WebUI Task 1 加载技能后却由主控制器直接执行，技能未按设计使用；Task 1 的 RED 阶段也很有代表性：测试故意去检查 build/strict 字段是否存在，但被测文件当时根本还没写，所以失败是必然的，这种红测的不是代码行为，而是"文件还没写"这个事实，仪式感强而无实际价值。收尾阶段 CI、README、Dockerfile、凭据处理等修复全部"直接修复"，说明方法论在收尾阶段已被放弃。

TDD 在 AI 协作下是放大器，但前提是 RED 信号有意义，而本项目中存在大量"假红"。真红方面：Task 10 的 Promise.race 缺少 await 被测试发现；Task 24 暴露 path.resolve 相对 CWD 的路径问题；--detectOpenHandles 揪出 46 个未清理的 setTimeout。假红方面：Task 14 的 toContain('build') 撞上"Build failed"的大写 B；Task 28/29 改测试预期而非修复代码。放大器成立的前提是人能区分"规格红"和"测试错红"。

subagent 自主运行取决于任务边界清晰度。WebUI 的 13 个 Task 中 11 条"人工干预：无"，但偏离全部发生在 Task 交界处：Task 24 集成阶段才发现 Task 3/4 各自全绿但联合语义有路径 bug；Task 7 中 subagent 擅自删除文件并合并上下文。小颗粒度加精确 SPEC 引用能有效锚定行为。

最优 task 颗粒度经迭代从 12 个拆至 30 个，原则为每步 2-5 分钟。最优形态：1 Task = 1 模块 + 1 个测试文件 + 至多 1-2 个模块集成，验收标准为"本模块全绿且全量回归无退化"。集成风险必须单独划成 Task，不能放进某个单个任务里。

SPEC/PLAN 质量直接影响实现质量。比如 Task 10 的依赖倒置，原计划实现"审批状态持久化记录"，但持久化模块到 Task 18 才有，正是规约不清导致偏离。而 WebUI 设计文档专门注明 approval\_pending.request 是 HITLRequest 类型而不是 ParsedAction，这从根本上防止了跑偏。确定的接口类型、Task 对应 SPEC 具体章节是质量的保证。

最有效的 prompt 和 context 策略可以归纳为四条。一是全局约束前置，明确要求 strict 模式，并且"现有 29 个单测必须全绿"；二是写明任务依据，给 subagent 的指令里写明"遵循 plan Task N"和"遵循 spec N"，让它直接读文档；三是把计划本身当作上下文，把测试代码直接写进计划里，subagent 只需要执行和修复；四是模糊即暂停，冷启动时就把"遇到模糊立刻暂停"固化为纪律，WebUI 的 Task 10 里 text 和 textContent 的差异也是等待用户确认才继续。

凭据和分发这两条工程要求，使我想清楚了很多原本会忽略的问题。Key 存在 .env 里，绝不进 config；处理 setup 引导和 setRawMode 隐藏输入；maskKey 只回显末四位；npm 全局安装需补 shebang；Docker 需显式 COPY；无 key 时 mock 回退等等。这些使 demo 形成能描述边界的产品。

如果重做这个项目，我会改变几件事。第一，冷启动要提前到 Brainstorming 后期，而不是等到 v1.1 才做；第二，计划代码先跑一遍 tsc --noEmit 验证再分发，WebUI 的计划多处 bug 消耗了 subagent 大量的迭代成本。第三，每个模块批次收尾时加一次跨模块测试，避免像 Task 24 那样到很晚才发现 Task 3 和 Task 4 的路径 bug。第四，收尾交付件，包括 CI、README、凭据处理，也硬性纳入流程。第五，集成测试避免向 package.json 写入空对象而覆盖 scripts.test，改成写入 .gitignore。

对 Superpowers 方法论的批判：它假设流程预算充足，但收尾"直接修复"证明预算有限；假设计划者比实现者可靠，对琐碎任务不成立；假设 RED 信号可信，但未区分规格红与测试红；隐式假设 Unix 工具链，Windows 上 cat 不可用、GBK 损坏 UTF-8；假设有人类评审检查点，实际被自动化测试替代。

方法论的价值不在流程本身，而在于决策成本前置到规格、验证成本后置到测试。本项目前置正确，但其平台假设和人工假设须显式打折，收尾阶段尤其要防止技能只在前半程生效。

（使用AI进行润色）

