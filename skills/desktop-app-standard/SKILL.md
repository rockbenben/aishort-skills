---
name: desktop-app-standard
description: >-
  Scaffold, maintain or audit Tauri and Electron apps, packaging, updaters and CI.
  用于桌面整体验收（含 WPF）和 .NET SDK／TFM 静态审计。

permissions:
  filesystem: Read the selected project and write requested reports or project changes.
  network: Query upstream versions and changelogs during online audits.
  env: Optional GitHub audit token by explicit flag. Signing secrets belong to release jobs only.
  shell: Run Node.js checks. Build and release workflows require separate authorization.

metadata:
  version: "0.9.85"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/desktop-app-standard
    emoji: "📐"
    requires:
      bins: ["node"]
    files:
      - scripts/audit.mjs
      - scripts/check-workflow.mjs
      - scripts/check-evidence.mjs
      - scripts/collect.mjs
      - scripts/observe-electron.mjs
      - references/collection.md
      - references/electron-collection.md
      - references/coverage.md
      - templates/evidence.example.json
      - tests/**
      - scripts/core.mjs
      - scripts/app-context.mjs
      - scripts/ci-traps.mjs
      - scripts/winget-bash.mjs
      - scripts/vendor/unbash.mjs
      - scripts/vendor/unbash-LICENSE.txt
      - scripts/winget-commands.mjs
      - scripts/winget-order.mjs
      - scripts/vendor/js-yaml.mjs
      - scripts/vendor/js-yaml-LICENSE.txt
      - scripts/delivery-checks.mjs
      - scripts/dotnet.mjs
      - scripts/review-baseline.mjs
      - scripts/checksums.mjs
      - scripts/release-version.mjs
      - scripts/release-state.mjs
      - scripts/release-assets.mjs
      - references/desktop-acceptance.md
      - references/house-style.md
      - references/bootstrap.md
      - references/upgrade-dependencies.md
      - references/version-targets.json
      - references/workflow-examples.md
      - references/ci-traps.md
      - references/tauri.md
      - references/electron.md
      - references/adopt-checklist.md
      - references/report-and-baseline.md
      - references/verification-performance.md
      - templates/workflows/ci.yml
      - templates/workflows/release-tauri.yml
      - templates/workflows/release-electron.yml
      - templates/desktop-policy.example.json
      - templates/release-plan.md
      - templates/winget-readiness.example.json
      - templates/performance-record.md
---

# Desktop App Standard

## 任务入口

定位应用、锁文件与构建工作流。首次封装 Next.js 用 nextjs-to-electron 或 nextjs-to-tauri，WPF 原生问题用 wpf-desktop，界面评审用 desktop-app-style。

- 新建从[搭建指南](references/bootstrap.md)开始。维护或排障按 [Tauri](references/tauri.md)、[Electron](references/electron.md) 追踪用户路径，沿用等效实现。
- 只读任务保持源码与依赖原状。可写任务含局部修复，按[项目约束](references/house-style.md#优先级)和[升级范围](references/upgrade-dependencies.md)处理已采用的依赖，迁移查[采用清单](references/adopt-checklist.md)。
- 发布排查从[具体 job 与规则](references/ci-traps.md)开始，实施查[工作流适配](references/bootstrap.md#适配已有应用的-workflow)。推 tag、配置 secrets、公开版本或提交 winget 需在授权范围内。

## 审计与证据

Node.js 22+ 运行 `node "{SKILL_DIR}/scripts/audit.mjs" "<repo>"`，替换为安装目录和仓库根。默认读取 Electron／Tauri 项目及 CI、查询上游，不执行项目代码。

- 私有项目或未授权联网时先加 `--offline --json`。在线审计默认匿名，可能向 GitHub、npm、crates.io、Electron 和 .NET 上游发送依赖名、Action 仓库名或版本号。`--ci-only` 仍可能联网。
- 仅获准认证查询时加 `--use-github-token`，按顺序读取 GITHUB_TOKEN 或 GH_TOKEN，仅用于 api.github.com。离线时不读取。
- 工作流模板不会随审计执行。Tauri 的 Linux 构建在临时 Ubuntu runner 上用 sudo 安装系统依赖。签名和发布凭据仅在对应 CI 步骤中配置，勿交给审计脚本。
- 对采用随包构建模板的项目，离线运行 `node "{SKILL_DIR}/scripts/check-workflow.mjs" .github/workflows/ci.yml package-lock.json`。发布工作流换成实际文件，加 `--release-electron` 或 `--release-tauri`。[检查范围](references/ci-traps.md#模板工作流检查)
- 用 Node.js 22.13+ 运行 `node --test "{SKILL_DIR}/tests/*.test.mjs"` 复验随包工具与模板。完整回归使用 npm、Git 和 Bash，Windows 使用 Git for Windows。
- 在 `ciFindings` 查看 Tauri 基础 JSON／JSON5 中的更新端点与公钥缺失提示，以及 Electron 更新器的 macOS ZIP 目标检查。另行核对平台覆盖、运行时注入、实际签名与更新包。
- `--dotnet` 查 SDK、TFM 和支持期，实际 SDK 在构建目录核实。混合仓库分别跑两种审计，按应用归并证据。
- 退出 2 表示离线或采集不完整，优先检查 `warnings`、`errors`、`scan.skipped`。采集完整时，CI 加 `--strict` 且存在未接受的 confirmed P0/P1 才退出 3，命中项见 JSON 的 `blocking`。退出 0 仍需人工复核启发式发现。其余非零表示执行错误。
- 核对[审阅范围与基线](references/report-and-baseline.md#基线策略)，保留旧基线，未覆盖的发现不能算已解决。

## 桌面整体验收

在应用根先运行 `node "{SKILL_DIR}/scripts/collect.mjs" project > evidence.json`，成功后运行 `node "{SKILL_DIR}/scripts/check-evidence.mjs" evidence.json`。按[文件采集](references/collection.md)、[Electron 运行采集](references/electron-collection.md)及[覆盖清单](references/coverage.md)选择必测场景。

按[跨框架验收](references/desktop-acceptance.md)逐应用核对兼容更新并复验。界面取样遵循 desktop-app-style 的「验收与交付」，共用证据。

## 验证与交付

按[验证矩阵](references/verification-performance.md)检查实际包和受影响路径，性能对比保持设备、数据与构建配置一致。[报告](references/report-and-baseline.md)列明发现、改动、实测与待验项。已授权发布按[发布验收](references/bootstrap.md#发布验收)追踪送达。
