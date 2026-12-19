# CI 与发布排查

在仓库根运行 `node <技能目录>/scripts/audit.mjs <repo> --ci-only`。查看 [TRAPS](../scripts/ci-traps.mjs) 的条件、严重度和修复建议，结合 [分发检查](../scripts/delivery-checks.mjs) 核对源码与安装器。多数规则逐行匹配，winget 发布顺序还解析 YAML 和命令。检查结果是候选，动态脚本、矩阵、跨 job 和复用工作流需追踪实际执行路径。

先核对运行的 SHA、触发事件、job、step、tag 和附件。区分取消、跳过和失败。其他 runner 的版本写入或 shell 声明不会自动传递；重跑前确认同 tag 没有并发写入者。运行成功后仍需核对用户能否拿到正确更新。

- 严重度与框架风险分开：报告里 CI & Release 是独立分区，不混进框架 P0/P1。
- P0 = 用户收不到（正确的）更新或发布必然失败；P1 = 安全/可复现性/部分用户受影响；P2 = house style 差距与卫生。
- 已知取舍（如未签名）：在 `.desktop-policy.json` 的 `deviations` 里写 `{ "rule": "<发现 id>", "reason", "revisitWhen" }`，该发现即标为 `accepted`，单列在“已接受的偏离”，不计入 P0/P1/P2；缺 reason 或 revisitWhen 的不予接受，另报 `policy-deviation-undocumented`。
- `notice` = 符合 house style、只值得看一眼的提示（不计入 P0/P1/P2），如 `action-moving-ref`、`yarn-classic`。

## 模板工作流检查

在应用目录将单份工作流和实际锁文件路径传给 [check-workflow.mjs](../scripts/check-workflow.mjs)。按 npm、pnpm、Yarn Classic／Berry 或 Bun 锁文件核对 setup-node 的固定主版本、缓存和后续独立冻结安装步骤。检查 Tauri 密钥和密码的同名 secrets 引用。加 `--tauri` 时要求 tauri-action 同时收到两项。退出 0 表示符合模板，1 表示违反约束，2 表示输入无效。

发布模板使用 `--release-electron` 或 `--release-tauri`，核对标签、安装前定版、验证与构建依赖、提交、串行发布、草稿保护和最终发布步骤。Tauri 模式包含签名输入、草稿 ID 和资产验证步骤检查。

此检查适用于直接采用模板步骤的项目。它不执行命令、不解析复用工作流中的外部配置，也不核验锁文件内容和依赖是否一致。矩阵表达式、复合命令或自定义安装参数请结合实际构建复核。

Web/main 同步到桌面分支时，按[干净安装验收](upgrade-dependencies.md#webmain-同步到桌面分支)实际验证锁文件和桌面构建。

## 分发回归检查

源文件项由 delivery-checks.mjs 读取 C#、发布脚本与安装器配置生成候选，随 audit.mjs 的 ciFindings 输出。规则只识别已知写法，未命中不代表更新与发布已经正确；发布模板的真实资产验证和设备验收继续执行。静态审计不加载应用依赖，Electron YAML 与 Tauri JSON5/TOML 配置标为 `notice` / `unknown`，不据排版判定语言错误。`--installer` 在应用构建环境中校验生效的 Electron 或 Tauri JSON 配置；包含继承或 hook 的项目先导出/核对实际合并的 JSON，不能用无关文件替代。

## 工作流覆盖与权限说明

workflowCoverage 分别列出 pullRequest、release、delegated 和 manual 的静态证据。桌面应用缺少 PR 或发布入口时生成 workflow-pull-request-missing / workflow-release-missing 候选；分发渠道及 delegated workflow 由实际项目复核。只发现 tag 触发并不足以证明存在发布步骤。

release-permissions 在执行发布的 job 中查有效 permissions，job 自己声明权限时覆盖顶层权限。显式 secret/input token 的权限需向凭据来源核实。draft-never-published 独立判断公开状态；make_latest 只控制 latest 标识。DESKTOP_RELEASE_MODE: manual 保留人工公开约定。规则仍是启发式，复杂 YAML、动态 shell 与其他工作流公开需人工确认。

## 规则索引

运行 `node <技能目录>/scripts/audit.mjs --list-ci-rules` 离线列出当前 TRAPS 的默认严重度与编号。实际结果取决于项目和规则条件。
