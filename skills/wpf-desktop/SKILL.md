---
name: wpf-desktop
description: >-
  Build, debug, upgrade and package Windows WPF/XAML apps.
  用于 WPF 原生实现与排障，包括窗口生命周期、多屏 DPI、热键录制与选择、可选键盘钩子、登录自启、NuGet 和 .NET 10 LTS 发布。

metadata:
  version: "1.3.91"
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

从应用项目的 WPF 配置、启动入口和实际发布 profile 确定检查对象。新建或整体升级以 `net10.0-windows` LTS、稳定的 10.0.x SDK 和兼容 Desktop Runtime 为基线。对存量项目先核对用户的锁版要求、共享项目和已承诺的平台。

## 在目标项目中检查

把 `{SKILL_DIR}` 换为技能安装目录。在应用仓库根执行，路径也可以用绝对路径。检查失败返回非零。

- 优先用[自动采集](references/collection.md)直接检查 XAML、TRX、发布目录、包源和当前用户自启。用 [scripts/collect-window.ps1](references/native-window.md) 经 UIA 和 DWM 自动采集窗口状态。

- 先按[文件与实测规则清单](references/coverage.md)选择资源、TRX、XAML、截图及交互场景。用 `node "{SKILL_DIR}/scripts/check-observations.mjs" run.json --require smoke,layout` 核对宿主记录，把必测类型改为本次范围。
- 项目配置、NuGet、安装、更新和自启见[部署检查与人工验收](references/deployment-checks.md)。自启回读使用 .NET 10 和随模板声明的 NuGet 依赖。

- Node.js 22+ 运行 `node "{SKILL_DIR}/scripts/check-project.mjs" .` 检查采用[发布模板](templates/ci.yml)的 `.github/workflows/ci.yml`。也可直接传工作流文件。核对测试与烟测、签名顺序、同一提交和构件、ARM64 验证及草稿发布。保留模板的 job 和步骤 ID、脚本名与命令格式，可替换应用名及路径。自建工作流、精简架构或其他签名方案按[发布约定](references/github-actions.md)另验。
- 普通用户应用用 PowerShell 7 运行 `pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-manifest.ps1" "<app.manifest>"`，检查 asInvoker、uiAccess=false 和优先 PerMonitorV2。实际嵌入内容和窗口 DPI 仍需在目标机验证。
- 在受信任项目的构建目录运行 `pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-build.ps1" ./src/App/App.csproj`，用当前 SDK 和 MSBuild 求值检查 .NET 10、UseWPF 和 Windows 目标。采用模板的四个发布配置时加 `-Profiles`，检查 RID、自包含模式和输出目录是否互相覆盖。此命令会加载项目及导入文件，不执行发布。
- 对沿用模板接口与命名空间的受信任项目，运行 `node "{SKILL_DIR}/scripts/test-source.mjs" ./src/SettingsFile.cs`。改过文件名时追加原模板名。支持 `SettingsFile.cs`、`WindowBounds.cs`、`DialogWorkArea.cs`、`HotkeyCapture.cs`、`HotkeyPickerWindow.Hook.cs`、`ShellFileTypeIcons.cs`、`UpdatePackage.cs` 及 `SmokeStartup.cs` 方法片段。探针在临时目录编译执行指定源码，其他依赖使用随包样例。仅对能单独编译的兼容实现使用，临时目录不隔离系统权限。
- 在 Windows 安装 .NET 10 SDK 和 PowerShell 7.4+ 后运行 `node --test "{SKILL_DIR}/tests/*.test.mjs"` 回归随包模板。非 Windows 会跳过平台用例。模板通过不能证明目标应用已正确接入。

## 任务入口

| 用户目标 | 执行与验收依据 |
| --- | --- |
| 新建、升级或通用维护 | 按[项目配置](references/project-setup.md)和[依赖升级](references/upgrade-dependencies.md)核对实际 SDK、TFM 与 NuGet 解析值。通用维护还要检查所用的窗口、托盘、自启与分发路径。 |
| 修复具体故障 | 从[原生故障排查](#原生故障排查)选症状，复现用户操作，再验证受影响的正常入口。 |
| 修改 XAML 或评审窗口 | 视觉与键盘验收可用 `desktop-app-style`。原生实现见[主题与控件](references/project-setup.md#界面主题与控件库)和[窗口布局](references/window-layout.md)。 |
| 实现登录自启或修复自启设置 | 按[部署与状态回读](references/startup.md)选已承诺的模式，管理员自启复制[后端与隔离测试](references/startup-template.md)。 |
| 构建、签名、打包或发布 | 仅构建时核对目标配置与构建结果。签名、打包或发布时按[发布流程与产物验证](references/github-actions.md)选择对应产物，安装、升级及卸载按涉及的路径和渠道门禁验收。公开发布或提交 winget 按用户授权执行。 |
| 只读评估 | 使用仓库文件、已有产物、日志和包源。仅查 SDK／TFM 时可用 `desktop-app-standard` 的 `audit.mjs <repo> --dotnet`，也可对照[SDK 与支持期](references/upgrade-dependencies.md#对齐技能指定的大版本)手工核对。 |

用户指定只读时，保持项目、构建产物和系统状态原样。只报告时，可在允许的本地环境复验并说明发现。实施时可复用覆盖当前实现的构建或测试记录作为基线。可写任务按[建议依赖规则](references/upgrade-dependencies.md#已采用的建议依赖必须升级)处理已采用的组件和必要迁移。

## 通用方案优先

先找已有实现，按任务选模板。首次接入从应用正常入口验证，后续复用覆盖相同配置的记录。隔离测试只证明模板行为。

### 窗口、设置与测试入口

- 将[启动分流片段](templates/SmokeStartup.cs)合入 App 类，按[烟测入口](references/dev-switches.md#--smokeci-里防-xaml-错误带到发版)接入布局和结果断言。烟测在常规单实例锁、用户配置及系统注册前分流。托盘、热键和重复启动共用唤回逻辑。关闭后重建，隐藏可复用，最小化先还原。
- 合并 [DPI 清单](templates/app.manifest.xml)，用 [WindowBounds](templates/WindowBounds.cs) 保存普通边界及最大化状态，[DialogWorkArea](templates/DialogWorkArea.cs) 限制对话框。动态主题用语义资源，长文本留出操作空间。
- 按[热键录制与选择](references/hotkeys.md)接入 [HotkeyCapture](templates/HotkeyCapture.cs) 和[选择窗口](templates/HotkeyPickerWindow.xaml)，按执行端能力启用前缀与左右修饰键，录制期间暂停已有绑定。需要抑制锁定键时可选用[前台录制钩子](references/hotkeys.md#可选系统键盘钩子)，按[独立桌面测试](references/hotkeys.md#独立桌面测试)验证安装与释放。按扩展名取图标时在后台 Shell 线程用 [ShellFileTypeIcons](templates/ShellFileTypeIcons.cs)。
- [配置保护](references/data-settings.md#配置损坏后自动保存把原文件覆盖成默认配置)区分缺失、损坏与不支持的版本。设置页分别维护草稿、已保存偏好和系统回读值。

### 安装与分发

按 [项目配置](references/project-setup.md) 选择安装器和便携包。自启接入 [隔离模板](references/startup-template.md)，用 ReadState [回读系统状态](references/startup.md)，迁移前确认旧路径归属。安装身份、清理或自启变化时用旧版本升级复验；改原生依赖时按目标架构运行发布件。应用内下载自包含 ZIP 可用 [UpdatePackage](templates/UpdatePackage.cs)。

### 例外

| 触发条件 | 保留的差异 |
| --- | --- |
| 已发布的安装身份、历史任务名、Run 名或旧版文件布局涉及存量用户 | 保留原标识和迁移代码，在模板入口接入，沿用旧版到新版的隔离回归。 |
| 全用户安装、可切换安装范围，或卸载可能由另一账户提权 | 使用卸载器内置或受保护的清理组件；按账户与目标路径识别本次安装的条目。按用户安装的 helper 只适用于原账户的普通权限卸载器。 |
| 产品明确仅提供便携包、普通权限登录或特定架构 | 只复制承诺的包型和权限模式对应的部分。 |

## 原生故障排查

| 现象 | 从这里查 |
| --- | --- |
| 首开白闪、冷启动慢、窗口重开失效、托盘图标消失或焦点异常 | [启动、窗口与托盘生命周期](references/window-lifecycle.md) |
| 面板反复唤出时随条目数变慢，或显示后马上消失 | [检查列表布局](references/window-lifecycle.md#面板重复唤出时随条目数变慢) · [检查透明度与失焦收起](references/window-lifecycle.md#面板刚唤出就消失) |
| 跨屏坐标、小屏对话框、托盘菜单落位、标题栏命中、系统贴靠、主题、胶囊变椭圆或长译文错位 | [窗口布局、DPI 与主题](references/window-layout.md) |
| Shell 图标与定位、外部窗口/锁键查询、热键、登录自启或权限状态异常 | [Shell 集成与输入](references/shell-input.md) |
| 配置回写、扫描卡顿、临时文件或列表状态异常 | [配置、文件与视图状态](references/data-settings.md)。设置互相覆盖时查[回填与保存回归](references/dev-switches.md#设置回归回填与保存)。 |
| 保存失败却找不到弹框、Dispatcher 回调导致测试宿主退出 | [保存失败的行内提示与模态警告](references/dev-switches.md#保存失败的行内提示与模态警告) |
| 测试引用失败、包大小或版本异常、XAML 漏检、更新缓存残缺 | [构建、发布与更新故障](references/packaging-issues.md) |

## 验证与交付

常规走查用项目主语言和一组常用显示条件，按 `desktop-app-style` 技能的桌面界面验收清单选取代表窗口。宿主已有截图覆盖本次界面状态和显示条件时可直接复用。需要一次截取多个 WPF 场景时，查[批量截图实现](references/screenshots.md)。

用[烟测脚本](templates/test-release-smoke.ps1.txt)确认发布件能启动并布局。交互问题仍需从真实控件操作。以登录自启为例，依次核对保存反馈、系统注册结果和重开后的显示；只有实际登录触发才能证明自启生效。

按[开发与验证工具](references/dev-switches.md)选择现有测试、XAML smoke、STA 测试或针对性探针，核对实际执行的用例数。实施布局与交互修复或进行实机验收时，在实际 Windows 窗口按出问题的屏幕、缩放和输入方式复验。自启按[验证层级](references/startup.md#验证结果)区分隔离测试、系统回读和真实登录。交付时注明修复的用户路径、实测结果与仍需目标环境验证的部分。
