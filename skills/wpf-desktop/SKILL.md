---
name: wpf-desktop
description: >-
  Use when building, maintaining, upgrading, debugging, or releasing Windows WPF/XAML
  (.NET 10 LTS) desktop apps—including logon startup, windows, multi-monitor DPI,
  tray, NuGet/SDK upgrades, Inno Setup packaging, and CI. Windows WPF/XAML 应用开发、
  维护、自启/DPI/托盘排查与打包发布。Do NOT use for standalone static .NET SDK/TFM
  audits (use desktop-app-standard --dotnet) or Tauri/Electron/non-WPF apps.

metadata:
  version: "1.3.37"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/wpf-desktop
    emoji: "🪟"
    os: ["win32"]
    files:
      - project-setup.md
      - startup.md
      - startup-template.md
      - upgrade-dependencies.md
      - pitfalls.md
      - dev-switches.md
      - github-actions.md
      - templates/ci.yml
      - templates/package-release.ps1.txt
      - templates/UpdatePackage.cs
      - templates/ElevatedStartup.cs
      - templates/ElevatedStartup.Tests/ElevatedStartup.Tests.csproj.txt
      - templates/ElevatedStartup.Tests/Program.cs
      - templates/test-startup.ps1.txt
---

# WPF Desktop Apps

Inspect the WPF project's effective SDK, target framework, and user-visible behavior first.

## Guardrails & Baseline

- **.NET 10 LTS baseline:** Target `net10.0-windows` with a current stable 10.0.x build SDK and published runtime; adopt compatible stable libraries/APIs as needed ([upgrade-dependencies.md](upgrade-dependencies.md#对齐技能指定的大版本)).
- **Constraints & read-only boundary:** User platform, component, and read-only constraints take precedence. **Read-only assessments never run restore, build, tests, startup registration, or publication that could mutate project or OS state** — inspect files/feeds/existing logs and report findings plus proposed checks. For standalone static SDK/TFM/CI checks when available, invoke `desktop-app-standard`'s `audit.mjs <repo> --dotnet`.
- **Recommended dependencies:** In all writable tasks (including focused bug fixes), check and upgrade adopted recommended dependencies per [upgrade-dependencies.md](upgrade-dependencies.md#已采用的建议依赖必须升级).

## 1. Choose Scope & Entry

| Request scope | Required actions |
| --- | --- |
| **General maintenance** (or skill + repo only) | Review SDK, NuGet packages, logon startup ([startup.md](startup.md)), window/tray lifecycle, DPI, publish profiles, and delivery CI ([github-actions.md](github-actions.md)). Confirm gaps via existing smoke checks or targeted probes, then fix demonstrated issues with verifiable evidence. |
| **New app / whole upgrade** | Align [.NET target](upgrade-dependencies.md#对齐技能指定的大版本), configure structure/components/publish profiles via [project-setup.md](project-setup.md), decide logon-startup posture via [startup.md](startup.md), and adopt delivery workflows via [github-actions.md](github-actions.md). |
| **Feature or focused fault** | Follow the affected code path and companion changes, check adopted recommended dependencies, and use the diagnostic map below for symptom-specific checks. |
| **Read-only assessment / plan** | Inspect project files, existing artifacts, and configured feeds; preserve working tree and deliver evidence-backed findings and proposed checks. |

## 2. Diagnostic & Reference Map

| Symptom or task | Guide |
| --- | --- |
| White flash, slow startup, focus, multi-monitor placement, clipped controls, RTL text, shell icons, hotkeys, stale lists, blocking filters, config recovery, update cache | [pitfalls.md](pitfalls.md) (search by symptom heading, e.g. 「副屏上窗口位置算错」「德语界面上控件被挤没」「后台扫描完成了，筛选列表仍然卡顿」) |
| Lazy-loaded XAML smoke checks, WPF test hosts, layout screenshots, phase timing, intermittent activation, translation coverage, manual consent/drag-drop/recovery | [dev-switches.md](dev-switches.md) |
| Settings load, UI hydration, or saving one preference overwrites another | [Settings regression checks](dev-switches.md#设置回归回填与保存) |
| Settings freeze while Windows login startup is being queried | [Nonblocking startup queries and regression checks](startup.md#异步回读的隔离回归) |
| Ordinary vs elevated logon startup, account/path rejection, single-file task paths, stale startup settings | [startup.md](startup.md#按阶段排查失败) |
| Adopting or modifying [ElevatedStartup.cs](templates/ElevatedStartup.cs) | [startup-template.md](startup-template.md) |
| Elevated helper missing confirmation, RunAs wrong data dir, retry scope mismatch | [pitfalls.md](pitfalls.md)「提权重试进程在跑，却没有可操作的确认框」+ [dev-switches.md](dev-switches.md)「人工交互验收」 |
| Component selection, `global.json`, MTP/VSTest, publish profiles, Inno Setup, EXE PE icon | [project-setup.md](project-setup.md) |
| GitHub Actions CI, Azure Artifact Signing, packaging script, winget, in-app update | [github-actions.md](github-actions.md) |

## 3. Verify & Report

Apply only checks valid for the selected scope (skip state-changing commands in read-only mode):

- **Build & tests:** Restore/build with the effective SDK, verify actual executed case count via [test-result checks](dev-switches.md#测试运行与结果判定), and run the [smoke harness](dev-switches.md#--smokeci-里防-xaml-错误带到发版) when available; exercise affected windows and tray close/reopen on Windows.
- **Layout / DPI:** Verify on affected monitors/scales using [layout acceptance checks](dev-switches.md#截图的盲区) (screenshots alone do not prove reachability).
- **Startup / intermittent faults:** Measure via [timing probe](dev-switches.md#分段计时探针定位启动耗时) or [repeated trials](dev-switches.md#间歇性问题跑-n-轮记比分) with comparable conditions.
- **Logon startup:** Report applicability, changes, and evidence tier from [自启验收](startup.md#验证结果); template edits must also run [isolated tests](startup-template.md#隔离验证).
- **Delivery & upgrades:** Follow [产物验证](github-actions.md#产物验证) and include the [upgrade verification record](upgrade-dependencies.md#验证与交付记录).
- **Report:** State what was checked, found, changed, and verified — explicitly separating local checks, hosted CI runs, and real Windows/ARM64/device execution, and flagging unverified items.
