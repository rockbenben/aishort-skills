---
name: desktop-app-standard
description: >-
  Use when maintaining, upgrading, scaffolding, or auditing Tauri/Electron desktop apps
  (dependencies, packaging, auto-updates, release CI), or running static .NET SDK/TFM
  audits (--dotnet). Tauri/Electron 桌面应用维护、依赖升级、打包发布与审计；.NET SDK/TFM
  静态审计。Do NOT use for adding a desktop shell to Next.js (use nextjs-to-tauri or
  nextjs-to-electron) or implementing/fixing WPF apps (use wpf-desktop).

metadata:
  version: "0.9.33"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/desktop-app-standard
    emoji: "📐"
    requires:
      bins: ["node"]
    files:
      - scripts/audit.mjs
      - scripts/core.mjs
      - scripts/app-context.mjs
      - scripts/ci-traps.mjs
      - scripts/delivery-checks.mjs
      - scripts/dotnet.mjs
      - scripts/review-baseline.mjs
      - scripts/checksums.mjs
      - scripts/release-version.mjs
      - scripts/release-state.mjs
      - scripts/release-assets.mjs
      - references/house-style.md
      - references/bootstrap.md
      - references/upgrade-dependencies.md
      - references/version-targets.json
      - references/release-flow.md
      - references/workflow-examples.md
      - references/ci-traps.md
      - references/tauri.md
      - references/electron.md
      - references/adopt-checklist.md
      - references/report-and-baseline.md
      - references/verification-performance.md
      - references/sources.md
      - templates/workflows/ci.yml
      - templates/workflows/release-tauri.yml
      - templates/workflows/release-electron.yml
      - templates/desktop-policy.example.json
      - templates/release-plan.md
      - templates/winget-readiness.example.json
      - templates/performance-record.md
---

# Desktop App Standard

## 核心约束（优先于后续步骤）

- **边界分工**：Next.js 静态导出新接桌面壳转交 `nextjs-to-tauri` / `nextjs-to-electron`；WPF 实现、排障与发布转交 `wpf-desktop`（本技能仅用 `--dotnet` 做静态 SDK/TFM/CI 审计）。
- **用户约束与授权**：用户明确指定的平台、版本、组件和只读要求最高优先。**只读任务严禁修改任何项目文件、锁文件或 `.gitignore`，也不运行会改变状态的安装、构建或测试**。推送远程 tag、公开 Release、配置 secrets 与提交 winget 仅在用户明确授权范围内执行。
- **默认铁律**：默认策略、支持契约与偏离优先级以 [house-style.md](references/house-style.md) 为准（不以历史未验证状态跳过 CI）。Tauri/Electron 的**所有可写任务（含局部修复）**均须按 [upgrade-dependencies.md](references/upgrade-dependencies.md#已采用的建议依赖必须升级) 核对并升级已采用的建议依赖。

## 执行流程

### 1. 识别上下文与任务模式

先从应用所属 workspace、锁文件和构建入口确认框架与实际解析版本（不以声明范围冒充实际版本），再按用户目标匹配执行分支：

| 任务模式 | 执行要点与必读参考 |
| --- | --- |
| 通用维护 / 仅给仓库 | 运行在线审计；按 [Tauri](references/tauri.md) 或 [Electron](references/electron.md) 核查框架配对、安全、启动资源、打包与更新链，对照 [CI 模板](templates/workflows/ci.yml) 补齐测试与门禁；落实范围内可验证的修复，其余说明阻碍与复查条件。 |
| 新建骨架 / 整体升级 | 新项目按 [bootstrap.md](references/bootstrap.md) 生成骨架并确认分发渠道与目标平台；升级按 [upgrade-dependencies.md](references/upgrade-dependencies.md) 覆盖框架、前端、构建、测试与 CI，并用包管理器补查审计未覆盖的依赖。 |
| 局部功能或故障 | 沿故障路径及建议依赖配套迁移实施，其余改动限于任务所需；Windows 安装版图标异常按框架走 [Tauri 图标验收](references/tauri.md#windows-应用图标与任务栏) 或 [Electron 图标验收](references/electron.md#windows-图标排查与验收)。 |
| 只读巡检 / 评估 / 计划 | 从仓库文件、已有产物与上游版本采集证据，仅交付差距、影响与验证方案。 |
| CI / 发布 / 清单 / winget 排查 | 运行 `--ci-only`，按 [ci-traps.md](references/ci-traps.md) 逐 job 核实，按 [release-flow.md](references/release-flow.md) 检查实际送达与重跑策略。 |
| .NET SDK / TFM / CI 审计 | 运行 `--dotnet`，结合实际 SDK 与生效的 MSBuild 属性核实静态线索。 |
| 性能评估（启动/内存/体积） | 先按 [verification-performance.md](references/verification-performance.md) 在同环境记录基线，再测改动。 |

### 2. 运行只读审计（先取证）

`{SKILL_DIR}` 为本技能根目录（路径须加引号；脚本需 Node.js 22+，全程只读且不执行目标项目脚本）。默认不带 `--out` 直接输出终端；在线模式可读取 `GH_TOKEN` / `GITHUB_TOKEN`。

```sh
node "{SKILL_DIR}/scripts/audit.mjs" "<repo>"
node "{SKILL_DIR}/scripts/audit.mjs" "<repo>" --ci-only
node "{SKILL_DIR}/scripts/audit.mjs" "<repo>" --dotnet
node "{SKILL_DIR}/scripts/audit.mjs" "<repo>" --offline --json
```

- **保存报告（可选）**：追加 `--out "<ignored-dir>/audit-YYYYMMDD.json"`。父目录必须已存在且拒绝覆盖同名文件；目录选址遵循 [基线策略](references/report-and-baseline.md#基线策略)。
- **退出码处理**：
  - `0`：范围内采集完整 → 先读 `warnings`/`errors`，再排优先级。
  - `2`：离线、限流、跳过符号链接或 monorepo 路径未解析 → 在结论中明示未核验范围；限流时补充 `GH_TOKEN` 或改用 `--offline`（离线仍可定位本地问题），monorepo 切到具体应用子目录重跑。
  - 其他非零码：参数或路径错误 → 修正调用后重跑。

### 3. 核实线索与实施改动

- **二次取证**：`usageHints` 与 `ciFindings` 为静态启发式线索，修改前须结合锁文件、源码与 [sources.md](references/sources.md) 上游原文复核。
- **升级与新能力**：完成依赖升级后，按 [adopt-checklist.md](references/adopt-checklist.md#采用新能力) 评估目标版本的可选新 API。
- **工作流与发布链**：移植 CI 模板时按 [模板适配步骤](references/bootstrap.md#适配已有应用的-workflow) 同步复制配套脚本；发布验收遵循 [release-flow.md](references/release-flow.md#下载说明与发布验收)，应用内更新须从已安装 N 走通至 N+1。

### 4. 验证与交付

- 按 [verification-performance.md](references/verification-performance.md) 完成范围内验证，**分别报告**配置检查、本机、托管 runner 与真机验收结果；缺环境记为待验，性能结论必须基于同环境可比测量。
- 按 [report-and-baseline.md](references/report-and-baseline.md) 交付结论、实际改动、版本差距、验证证据与复查条件。仅在需跨次复查时，于人工审阅 audit JSON 后调用 `scripts/review-baseline.mjs` 生成已审阅基线。
