---
name: wpf-desktop
description: >-
  Build, debug, upgrade and package Windows WPF/XAML apps.
  用于 WPF 原生实现与排障，包括窗口生命周期、多屏 DPI、登录自启、NuGet 和 .NET 10 LTS 发布。

metadata:
  version: "1.3.53"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/wpf-desktop
    emoji: "🪟"
    os: ["win32"]
    files:
      - references/**
      - project-setup.md
      - pitfalls.md
      - github-actions.md
      - templates/ci.yml
      - templates/package-release.ps1.txt
      - templates/UpdatePackage.cs
      - templates/ElevatedStartup.cs
      - templates/ElevatedStartup.Tests/ElevatedStartup.Tests.csproj.txt
      - templates/ElevatedStartup.Tests/Program.cs
      - templates/test-startup.ps1.txt
---

# WPF 桌面应用

从应用项目的 WPF 配置、启动入口和实际发布 profile 确定检查对象。新建或整体升级以 `net10.0-windows` LTS、稳定的 10.0.x SDK 和兼容 Desktop Runtime 为基线。对存量项目先核对用户的锁版要求、共享项目和已承诺的平台。

## 任务入口

| 用户目标 | 执行与验收依据 |
| --- | --- |
| 新建、升级或通用维护 | 按[项目配置](references/project-setup.md)和[依赖升级](references/upgrade-dependencies.md)核对实际 SDK、TFM 与 NuGet 解析值。通用维护还要检查所用的窗口、托盘、自启与分发路径。 |
| 修复具体故障 | 从下表选症状，复现用户操作，再验证受影响的正常入口。 |
| 修改 XAML 或评审窗口 | 视觉与键盘验收可用 `desktop-app-style`。原生实现见[主题与控件](references/project-setup.md#界面主题与控件库)和[窗口布局](references/window-layout.md)。 |
| 实现登录自启或修复自启设置 | 查[部署、自启方式与状态回读](references/startup.md)。采用或修改随附模板时再读[接入与隔离测试](references/startup-template.md)。 |
| 构建、签名、打包或发布 | 查[发布流程与产物验证](references/github-actions.md)，对实际包型验证安装、升级及卸载。触发公开发布或提交 winget 需要相应授权。 |
| 只读评估 | 使用仓库文件、已有产物、日志和包源。仅查 SDK／TFM 时可用 `desktop-app-standard` 的 `audit.mjs <repo> --dotnet`，也可对照[SDK 与支持期](references/upgrade-dependencies.md#对齐技能指定的大版本)手工核对。 |

用户指定只读时，保持项目、构建产物和系统状态原样。只报告时，可在允许的本地环境复验并说明发现。实施时，先用既有构建或测试建立基线，再按任务范围修改。可写任务按[建议依赖规则](references/upgrade-dependencies.md#已采用的建议依赖必须升级)处理已采用的组件和必要迁移。

## 原生故障排查

| 现象 | 从这里查 |
| --- | --- |
| 首开白闪、冷启动慢、窗口重开失效、托盘图标消失或焦点异常 | [启动、窗口与托盘生命周期](references/window-lifecycle.md) |
| 面板反复唤出时随条目数变慢，或显示后马上消失 | [检查列表布局](references/window-lifecycle.md#面板重复唤出时随条目数变慢) · [检查透明度与失焦收起](references/window-lifecycle.md#面板刚唤出就消失) |
| 跨屏坐标、小屏对话框、标题栏命中、系统贴靠、主题或长译文错位 | [窗口布局、DPI 与主题](references/window-layout.md) |
| Shell 图标、热键、登录自启或权限状态异常 | [Shell 集成与输入](references/shell-input.md) |
| 配置回写、扫描卡顿、临时文件或列表状态异常 | [配置、文件与视图状态](references/data-settings.md)。设置互相覆盖时查[回填与保存回归](references/dev-switches.md#设置回归回填与保存)。 |
| 测试引用失败、包大小或版本异常、XAML 漏检、更新缓存残缺 | [构建、发布与更新故障](references/packaging-issues.md) |

## 验证与交付

**仅在用户明确要求截图时抓图。** 全面检查、XAML smoke、布局和实机交互验收默认记录测试结果、窗口与控件状态、坐标和操作结果。这条规则也适用于实机抓屏、离屏渲染、临时截图及工具自动返回的画面。工具强制抓图时改用其他验证手段，证据不足的项标为待验。按用户指定的窗口和状态截图，范围未指定时只拍任务所需的画面。明确需要批量截图时再查[批量截图指南](references/screenshots.md)。

按[开发与验证工具](references/dev-switches.md)选择现有测试、XAML smoke、STA 测试或针对性探针，核对实际执行的用例数。布局与交互在实际 Windows 窗口按出问题的屏幕、缩放和输入方式复验。自启按[验证层级](references/startup.md#验证结果)区分隔离测试、系统回读和真实登录。交付时注明修复的用户路径、实测结果与仍需目标环境验证的部分。
