# House style（默认做法）

以下是 Tauri/Electron 的默认选型。版本维护按 [依赖升级流程](upgrade-dependencies.md) 执行。

## 优先级

1. 先遵循用户本次明确要求。
2. 在已验证的兼容性和支持契约范围内，采用 [组件目标表](version-targets.json) 指定 major 内的最新兼容稳定版。目标不可达时，记录当前版本、目标、阻碍与复查条件，并继续其他升级。
3. 其余选型沿用适用的项目决策、本页默认值和上游默认值。项目 pin 形式与依赖管理工具可沿用，版本仍按升级流程检查。

已接受的审计偏离只影响报告。发布时需按实际支持范围适配并验证相应门禁。

项目需要声明安装器语言、平台范围或审计偏离时，可使用应用根目录的 [`.desktop-policy.json` 模板](../templates/desktop-policy.example.json)。限制平台可在 `deviations` 中填写 `{"rule":"platforms","value":["windows-x64"],"reason":"首发仅支持 Windows x64","revisitWhen":"完成 ARM64 安装验收"}`。接受某个发现时用它的 id 作为 `rule`。

## 通用方案

| 场景 | 可直接复用的规则或模板 | 应用接入参数 |
| --- | --- | --- |
| 日常 CI | 按锁文件还原依赖，以同一源码提交运行检查、测试和安装产物烟测。[CI 模板](../templates/workflows/ci.yml) | 目录、包管理器、测试命令、烟测入口 |
| GitHub 发布 | 统一 tag 定版、发布队列、草稿校验、已公开版本保护、Latest 与资产摘要回读。按已承诺架构验证实际产物。[发布流程](release-flow.md) | 支持矩阵、资产名、签名状态、下载说明 |
| 安装、升级与卸载 | 用实际安装器验证首次安装、旧版覆盖升级和卸载。检查配置保留、卸载记录、快捷方式和自启归属。[平台与产物](#平台与产物) · [验证矩阵](verification-performance.md#最小验证矩阵) | 安装范围、包标识、历史路径、向导语言 |
| 自启、托盘与窗口 | 自启默认关闭，设置回读真实状态。测试关闭、重新唤出、屏幕变化和离屏窗口恢复。[默认体验](#应用默认体验) · [验证矩阵](verification-performance.md#最小验证矩阵) | 托盘策略、启动参数、宿主的系统集成 API |
| 更新及交付 | 使用所安装包型对应的 feed、摘要和签名，实测 N→N+1；winget 只走一个提交来源。[发布与更新](release-flow.md) | Electron 更新清单与 blockmap、Tauri feed 与签名、既有渠道 |

CI 和发布脚本按宿主直接同步。NSIS 配置、更新信任协议和系统集成使用对应宿主实现。仅在已有用户或渠道依赖某个安装标识、路径、范围、信任密钥或包型时保留相关兼容逻辑，并记录验证路径。

## 平台与产物

| 平台 | 架构 | 默认安装与更新产物（Tauri / Electron builder） | 便捷产物 |
|---|---|---|---|
| Windows | x64、arm64 | NSIS 安装包（可自动更新） | portable zip / portable exe（免安装试用，标注不自动更新） |
| macOS | arm64、x64（Tauri 分架构；Electron 同一 job 双架构） | dmg；更新载体 Tauri `.app.tar.gz` / Electron zip | — |
| Linux | x64、arm64 | AppImage（自动更新载体）+ deb + rpm | Flathub/Snap 按需另议 |

- 默认覆盖全部 6 个目标。runner 不可用（如私有仓库没有 arm runner）时用交叉编译或在 policy 中声明偏离，不静默缩减。
- Linux 构建用 ubuntu-22.04（较旧 glibc，兼容面更广）；只有依赖要求时才升级。
- 安装包是正式产物；portable 只是便利。updater 指向的必须是可被替换的安装产物。
- **安装包界面语言。** 安装和卸载向导默认使用英文。用户或项目明确指定其他语言时，两个向导和自定义文案均遵循该约定。保留单一语言并关闭语言选择器。Tauri 在 `bundle.windows.nsis.languages` 指定打包器语言名（默认 `["English"]`），electron-builder 用 `nsis.installerLanguages`（默认 `["en_US"]`），两者都设 `displayLanguageSelector: false`。Electron 项目明确要求简体中文时，在应用根目录的 `.desktop-policy.json` 声明 `"installerLanguage": {"electron": "zh_CN"}`，配置检查和发布门禁均按该值核验。先确认安装器遇到已有安装时会显示向导还是直接升级。只需预览且启动可能触发升级或卸载时，在可还原的系统环境中打开实际产物，分别核对首次安装和已有安装的路径、自定义页面、按钮和提示。应用的临时数据目录无法隔离安装目录和注册表。系统和应用的界面语言可以独立切换。[Tauri 配置](https://v2.tauri.app/reference/config/#nsisconfig)、[electron-builder NSIS 配置](https://www.electron.build/docs/api/app-builder-lib.interface.nsisoptions/)
- Electron Forge 与商店渠道按 [实际包型与更新协议](electron.md#选择打包和更新协议) 验收。

## 工具链

- **Node**：当前 Active LTS（按 nodejs/Release 官方 schedule 判定，不写死 major）。
  - CI 钉具体 major 以便复现；`audit.mjs` 会在该线进入 maintenance/EOL、落后于最新 LTS 时报出来。**不要写 `node`/`latest`**：那会跟到非 LTS 的 Current 线。
  - `engines.node` 与 CI 钉版是**两件事，不要混**：`engines` 表达「这段代码最低能在什么 Node 上跑」，CI 钉版表达「这次发版用什么版本构建」。`engines` 的下限应当**从工具链自己的 `engines` 约束里取**（如 ESLint 10 要求 `^20.19.0 || ^22.13.0 || >=24`、Vite 8 要求 `^20.19.0 || >=22.12.0`，取其交集并排除已 EOL 的线），而不是抄 CI 的 major——照抄会声明一个根本装不起来的下限（Vite 8 装不上 Node 18），也会让 Node 20 这类已 EOL 的线继续被声称支持。
  - `.nvmrc` / `.node-version` 是**可选**的便利件，给本地开发指个版本用；它不是契约，也不必与 `engines` 一致。**少一处要同步的东西。**
  - `audit.mjs` 的 P 级只针对 CI 的 `node-version` / `node-version-file`；本地 `.nvmrc` 过期只作 Heads-up。
  - Node 只是构建工具，不是应用运行时（Electron 内置 Node，版本由 Electron major 决定）。
- **npm**：默认包管理器。CI 用 `npm ci`（锁文件入库，按 `integrity` 校验），本地用 `npm i`。锁文件是唯一事实来源。
  - Yarn / pnpm / bun 项目不强迁：脚本照样能读它们的锁文件。存量 Yarn 1 项目 CI 必须 `--frozen-lockfile`；需要迁移包管理器时，独立验证安装、缓存和锁文件行为。
- **Rust（Tauri）**：stable toolchain；Cargo.lock 入库；遵守目标 crate 的 MSRV。

## 框架选择（新应用）

- **Tauri**：默认首选 Tauri 2，JS／Rust 兼容组合统一按[Tauri 配套规则](tauri.md#版本配套)选择。
- **Electron**：需要 Chromium 一致渲染或 Node 生态时选用。按 [打包和更新协议](electron.md#选择打包和更新协议) 选 Forge 或 builder。

## 版本与发布

GitHub 发布默认由维护者打 tag，工作流在同一提交上先验证再打包，资产通过门禁后自动公开。按 [发布流程](release-flow.md) 适配渠道、手动发布、重跑与多应用发布。

## 签名

| 层 | 默认 |
|---|---|
| Tauri updater 签名 | 必须；私钥只在 secrets；不随意轮换（旧客户端只信旧公钥） |
| Windows | 公开分发采用签名，首选 Azure Artifact Signing；未签名期间在 release 说明提示 SmartScreen |
| macOS | Developer ID + 公证；没有 Apple 账号时 Tauri 用 ad-hoc（`signingIdentity: "-"`）并写明打开方式；Electron 未签名则 macOS 只能手动更新 |
| Linux | 无系统签名；SHA256SUMS；attestation 按需 |

## winget

- winget 是 Windows 的次要渠道，GitHub Release 才是事实来源。
- 每个包使用一条提交路径。默认由 `winget-manifests` 的 `apps.json` 登记，中央任务巡检 Release、生成清单并向 winget-pkgs 提交 PR。仓库自行提交时按 [winget 发布衔接](release-flow.md#winget-与直接发布的衔接) 配置。

## 依赖与 Action

- 新项目默认使用 Action 大版本标签。升级项目时阅读最新稳定 major 的迁移说明，调整工作流和 runner 后验证，并保留项目原有的 pin 策略。
  - 项目要求完整 SHA 或精确版本时，更新到已核实的稳定 release 对应的提交或版本。
  - 产物写入类 Action 使用可移动标签时，审计会记为 `action-moving-ref` 提示。核对 release 创建、attestation 与上传步骤的权限。
- 沿用既有仓库的 Dependabot 配置；已有自动更新配置不替代本次依赖升级和验证。

## 应用默认体验

- 登录自启默认关闭。关闭到托盘由产品需求决定。遥测默认关闭，开启需声明并获同意。
- Electron：`contextIsolation`、`sandbox`、禁用 `nodeIntegration`、严格 CSP、窄 IPC。Tauri：最小 capabilities，Rust command 边界校验输入。
- 常驻托盘应用创建拖放或剪贴板临时文件时，按实际保留期清理应用拥有的过期文件。运行期间也要触发清理，跳过仍在使用的文件。

## 何时重新评估

上游改变推荐（如 Tauri pipeline 文档、electron-builder 签名方式、GitHub runner/attestation 变化）、平台签名政策变化、用户群出现新平台/架构需求、或某条偏离到了 revisitWhen。
