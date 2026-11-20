---
name: desktop-app-standard
description: Build, maintain or audit Tauri and Electron apps, including dependencies, packaging, updates and CI. Also supports static .NET SDK and TFM audits. Use nextjs-to-tauri or nextjs-to-electron to add a desktop shell to Next.js.

metadata:
  version: "0.9.27"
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

从应用所属 workspace、锁文件和构建入口确认框架及实际版本。用户指定的组件、平台、版本和只读要求优先。Next.js 新接桌面壳使用 `nextjs-to-tauri` 或 `nextjs-to-electron`。WPF 实施使用 `wpf-desktop`，专查 .NET SDK、TFM 或 CI 配置时运行本技能的 `--dotnet` 静态审计。

## 按目标选择入口

| 用户目标 | 检查、实施与验收 |
| --- | --- |
| 只给技能与仓库，或笼统要求维护 | 先运行在线审计，再按 [Tauri](references/tauri.md) 或 [Electron](references/electron.md) 检查框架配对、安全配置、启动与资源、打包和更新链路，并对照 [CI 模板](templates/workflows/ci.yml) 检查实际测试矩阵和门禁。用代码、锁文件或产物核实发现，落实范围内可验证的修复与 CI 缺口；其余差距说明阻碍和复查条件。 |
| 新建、整体升级或按本技能全面改造 | 新项目先按[起手步骤](references/bootstrap.md)生成骨架。按[依赖升级](references/upgrade-dependencies.md)覆盖框架、前端、构建、测试和 CI，验证更新后的锁文件、启动及适用的发布产物。 |
| 局部功能或故障 | 沿故障路径及下述建议依赖升级涉及的配套迁移实施，其余改动限于任务所需；按[验证与优化](references/verification-performance.md)验收受影响路径。 |
| Windows Electron 安装版图标异常 | 按 [Windows 图标排查与验收](references/electron.md#windows-图标排查与验收)核对实际安装的产物、快捷方式与任务栏显示。 |
| 只读巡检、评估或计划 | 从仓库文件、现有产物与上游版本采集证据。交付差距、影响和验证办法，保持项目文件及锁文件原样。 |
| 排查 CI、草稿、更新清单、签名或 winget | 运行 `--ci-only`，按 [CI 陷阱](references/ci-traps.md) 核对命中的 job，按[发布流程](references/release-flow.md)检查实际送达。 |
| 查 .NET 的 TFM 支持期、SDK 下限、rollForward 或 CI 配置 | 运行 `--dotnet`，用实际 SDK 和生效的 MSBuild 属性核实静态线索。 |
| 测启动速度、内存或体积 | 先按[性能验证](references/verification-performance.md)记录相同环境下的基准，再测改动。 |

## 已采用的建议依赖升级

Tauri/Electron 每次任务均按[依赖升级规则](references/upgrade-dependencies.md#已采用的建议依赖必须升级)核对已采用的建议依赖，包括局部修复。升级到目标版本后，按[采用清单](references/adopt-checklist.md#采用新能力)评估可选新 API。

## CI 与发布的日常检查

新建和全面维护时先确认实际分发渠道和应用承诺的平台。按[发布流程](references/release-flow.md)选择发布链、核对 PR 和 release 证据，并处理 CI 定版与重跑。需要移植 workflow 时，按[模板适配步骤](references/bootstrap.md#适配已有应用的-workflow)复制模板及配套脚本。

## 运行审计

从任意目录调用随附脚本，替换并引用实际路径。未指定 `--out` 时只输出终端；保存报告及基线时按[报告策略](references/report-and-baseline.md#基线策略)选用忽略目录，只读任务不为此修改 `.gitignore`。在线模式可读取 `GH_TOKEN` 或 `GITHUB_TOKEN`。

```sh
node "{SKILL_DIR}/scripts/audit.mjs" "<repo>" --out "<report-dir>/audit.json"
node "{SKILL_DIR}/scripts/audit.mjs" "<repo>" --ci-only
node "{SKILL_DIR}/scripts/audit.mjs" "<repo>" --dotnet
node "{SKILL_DIR}/scripts/audit.mjs" "<repo>" --offline --json
```

审计只读项目，不运行应用脚本。`--out` 只创建指定的新文件。退出码 **0** 表示范围内采集完整，**2** 表示离线、限流、无法解析或范围受限，其他非零码表示调用失败。先读 warnings/errors，再判断优先级；离线结果仍可用于定位本地问题。

## 判断与交付

- [House style](references/house-style.md) 统一规定平台矩阵、英文安装／卸载界面、工具链与 Action 策略，并说明支持契约和 policy 的优先级；不将历史未验证状态当作跳过 CI 的理由。
- 按[验证与优化](references/verification-performance.md)选择本次范围内的检查。只读评估不运行会改动状态的安装、构建或应用测试；配置、本机、远程 runner 与设备结果分别报告。
- 用锁文件、仓库代码及[上游原文](references/sources.md)核实 `usageHints` 和 CI 线索。整体升级时用包管理器补查框架审计未覆盖的依赖。
- 按[报告与基线](references/report-and-baseline.md)交付证据、实际改动、版本差距、验证结果及复查条件；性能结论使用可比测量，缺环境记为待验。需要跨次复查时再保存已审阅 release 基线。
- 应用内更新按[发布验收](references/release-flow.md#下载说明与发布验收)从已安装 N 走通 N+1。远程 tag、公开 release、secrets 与 winget 按用户授权处理。
