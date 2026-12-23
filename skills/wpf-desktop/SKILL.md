---
name: wpf-desktop
description: >-
  Use when building, debugging, upgrading or packaging Windows WPF/XAML apps.
  用于 WPF 原生实现与排障，包括窗口生命周期、多屏 DPI、热键录制与选择、常驻应用热键失效、后台执行与框架替换评估、Windows 自动化（剪贴板、UIA、断点恢复）、可选键盘钩子、登录自启、NuGet 和 .NET 10 LTS 发布。

metadata:
  version: "1.3.102"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/wpf-desktop
    emoji: "🪟"
    os: ["win32"]
    files:
      - references/**
      - scripts/**
      - tests/**
      - templates/HotkeyCapture.cs
      - templates/HotkeyPickerWindow.xaml
      - templates/HotkeyPickerWindow.xaml.cs
      - templates/HotkeyPickerWindow.Hook.cs
      - templates/SmokeStartup.cs
      - templates/SettingsFile.cs
      - templates/app.manifest.xml
      - templates/DialogWorkArea.cs
      - templates/WindowBounds.cs
      - templates/ShellFileTypeIcons.cs
      - templates/ci.yml
      - templates/global.json
      - templates/setup-x64.isi
      - templates/per-user-uninstall.isi
      - templates/test-installed-release.ps1.txt
      - templates/test-release-smoke.ps1.txt
      - templates/package-release.ps1.txt
      - templates/publish-release.ps1.txt
      - templates/UpdatePackage.cs
      - templates/ElevatedStartup.cs
      - templates/ElevatedStartup.Tests/ElevatedStartup.Tests.csproj.txt
      - templates/ElevatedStartup.Tests/Program.cs
      - templates/test-startup.ps1.txt
---

# WPF 桌面应用

先确认应用项目、启动入口、目标平台和实际发布 profile。沿用项目已有实现，只接入本次需要的模板。

## 任务入口

- **只读评估**只查仓库文件、已有产物、日志和包源，保持项目、构建产物和系统状态原样。下文涉及构建、启动、安装和登录的步骤仅列为待验。仅查 SDK／TFM 时可用 `desktop-app-standard` 的 `audit.mjs <repo> --dotnet`，或[手工核对基线](references/upgrade-dependencies.md#对齐技能指定的大版本)。
- **只报告**可在获准的本地环境复验。用户同时要求只读时，遵守只读限制。
- **允许修改**时，先核对锁版要求和共享项目，按[依赖升级](references/upgrade-dependencies.md)处理已采用的建议依赖与必要迁移。局部修复不自动扩大到框架迁移。

| 用户目标 | 实现与验收依据 |
| --- | --- |
| 新建、整体升级或通用维护 | 按[项目配置](references/project-setup.md)选择组件和分发方式。新建和整体升级对齐 [.NET 10 LTS 基线](references/upgrade-dependencies.md#对齐技能指定的大版本)。通用维护覆盖实际使用的窗口、托盘、自启和分发路径。 |
| 评估替换 WPF 或拆分后台引擎 | [定位阻塞与验证依赖边界](references/project-setup.md#评估框架替换与后台执行) |
| 修复具体故障 | 从[原生故障排查](#原生故障排查)选症状，复现用户操作，再验证受影响的正常入口。 |
| 修改 XAML 或评审窗口 | 查[主题与控件](references/project-setup.md#界面主题与控件库)和[窗口布局与 DPI](references/window-layout.md)。 |
| 接入托盘、热键或 Shell | 查[窗口与托盘生命周期](references/window-lifecycle.md)、[热键录制与选择](references/hotkeys.md)或[Shell 集成与输入](references/shell-input.md)。 |
| 自动化写回剪贴板、操作外部控件或中断后续跑 | [Windows 自动化](references/windows-automation.md)涵盖并发写入、UI Automation 重试和跨重启防重。 |
| 保存设置或实现登录自启 | 按[配置保护](references/data-settings.md#配置损坏后自动保存把原文件覆盖成默认配置)处理读写。按[自启部署与回读](references/startup.md)选择模式，管理员自启接入[后端与隔离测试](references/startup-template.md)。 |
| 增加烟测或交互测试 | 按[开发与验证工具](references/dev-switches.md)选择 XAML smoke、STA 测试或针对性探针。 |
| 构建、签名、打包或发布 | 仅构建时核对目标配置与构建结果。分发时按[产物验证](references/github-actions.md#产物验证)逐包核对运行证据。`package-release` 通过仅证明 x64 解包应用跑过烟测。ARM64 另验原生运行，安装版另验安装、启动和适用的升级卸载路径。公开发布或提交 winget 须有用户授权。 |

### 例外

| 触发条件 | 保留的差异 |
| --- | --- |
| 已发布的安装身份、历史任务名、Run 名或旧版文件布局涉及存量用户 | 保留原标识和迁移代码，在模板入口接入，沿用旧版到新版的隔离回归。 |
| 全用户安装、可切换安装范围，或卸载可能由另一账户提权 | 按[卸载范围](references/github-actions.md#卸载时清理自启)分派清理。按用户安装的 helper 仅适用于原账户的普通权限卸载器。 |
| 产品明确仅提供便携包、普通权限登录或特定架构 | 只复制承诺的包型和权限模式对应的部分。 |

## 原生故障排查

| 现象 | 从这里查 |
| --- | --- |
| 首开白闪、冷启动慢、窗口重开失效、托盘图标消失或焦点异常 | [启动、窗口与托盘生命周期](references/window-lifecycle.md) |
| 面板反复唤出时随条目数变慢，或显示后马上消失 | [检查列表布局](references/window-lifecycle.md#面板重复唤出时随条目数变慢) · [检查透明度与失焦收起](references/window-lifecycle.md#面板刚唤出就消失) |
| 跨屏坐标、小屏对话框、托盘菜单落位、标题栏命中、系统贴靠、主题、胶囊变椭圆或长译文错位 | [窗口布局、DPI 与主题](references/window-layout.md) |
| Shell 图标与定位、外部窗口/锁键查询、全局监听或提权异常 | [Shell 集成与输入](references/shell-input.md) |
| 界面卡住、退到托盘或解锁后全局热键失效 | [热键接收与恢复](references/hotkey-runtime.md) · [常驻应用稳定性验收](references/dev-switches.md#常驻应用稳定性验收) |
| 快捷键录制异常或注册失败 | [录制与选择](references/hotkeys.md) · [全局热键](references/shell-input.md#全局热键与快捷键录制) |
| 登录自启设置与系统状态不一致 | [自启部署与排查](references/startup.md)。分别核对设置草稿、已保存偏好和系统回读值。 |
| 配置回写、扫描卡顿、临时文件或列表状态异常 | [配置、文件与视图状态](references/data-settings.md)。设置互相覆盖时查[回填与保存回归](references/dev-switches.md#设置回归回填与保存)。 |
| 保存失败却找不到弹框、Dispatcher 回调导致测试宿主退出 | [保存失败的行内提示与模态警告](references/dev-switches.md#保存失败的行内提示与模态警告) |
| 测试引用失败、包大小或版本异常、XAML 漏检、更新缓存残缺 | [构建、发布与更新故障](references/packaging-issues.md) |

## 在目标项目中检查

从目标应用仓库运行检查，把 `{SKILL_DIR}` 换为技能安装目录。使用 Node.js 22+，PowerShell 版本按各采集器要求选择。检查返回非零时查明原因。

| 检查对象 | 入口 |
| --- | --- |
| XAML、TRX、发布目录、包源与当前用户自启 | 优先[自动采集](references/collection.md)。 |
| 正在运行的窗口 | 用 [UIA 和 DWM 采集窗口状态](references/native-window.md)。 |
| 资源、截图、交互记录或兼容模板的源码 | 按[文件与实测规则](references/coverage.md)选择输入和必测场景。 |
| MSBuild、清单、CI、安装、更新与自启回读 | 按[部署检查](references/deployment-checks.md)选择符合项目约定的命令。 |

## 验证与交付

复用本地或 CI 记录时，逐项核对源码（含未提交改动）、还原结果、SDK、目标框架、发布配置和场景。按[任务入口](#任务入口)的权限补验缺失或输入已变的部分。首次接入从应用正常入口验证。核对实际执行的用例数，区分[发布件烟测](templates/test-release-smoke.ps1.txt)、真实控件操作和[实际登录触发](references/startup.md#验证结果)。

常规界面走查可按 `desktop-app-style` 选择代表窗口，用项目主语言和一组常用显示条件检查视觉与键盘操作。需要多场景截图时查[批量截图](references/screenshots.md)。布局或交互修复在真实 Windows 窗口按出问题的屏幕、缩放和输入方式复验。

交付时说明用户操作路径、实测结果和仍需目标环境验证的部分。
