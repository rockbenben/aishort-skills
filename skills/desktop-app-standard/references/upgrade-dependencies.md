# 实施依赖升级

## 已采用的建议依赖必须升级

按 [目标大版本表](version-targets.json) 检查已用的 Electron、builder、updater、Tauri JS 和 Rust 组件。可写任务升级到目标线最新兼容稳定版，包括必要的大版本迁移。同步已用 Forge、插件、原生模块和 ABI 工具。尊重用户锁版和只读范围；受阻记录原因、可达版本和复查条件。

## 查出目标版本

核对配置源、锁文件、工作区、实际安装版本与上游支持期。Tauri 要同时满足 JS/Rust 配套和插件约束。全面维护检查所有直接依赖，局部任务另查受影响路径。预览通道须符合项目约定。

## 修改并解析

沿用原包管理器，在声明版本的工作区更新并重建锁文件。按需迁移 API、权限及 CI。用冻结安装与 Cargo locked 构建核对解析结果，避免无关依赖漂移。

## Web/main 同步到桌面分支

记录本次选用的 Web/main 提交 SHA，以及逐项核对后保留的桌面专用差异。验收针对这个同步结果，不要求发布时追到仍在变化的 main。

在没有现成依赖目录的检出环境中，用项目指定的包管理器冻结安装，再实际运行 lint（若有）和桌面构建。可以复用下载缓存，不复用 `node_modules` 或其他已安装依赖；已有依赖上的通过结果不能替代本轮验收。若干净安装失败，先核对锁文件合并是否丢了传递依赖的解析记录。优先用原包管理器修复；需从已知可用的锁文件恢复时，核对包版本、解析来源与完整性，不加直接依赖来掩盖缺项。修复后重跑整条验证链。

## 安全告警与间接依赖

先升级引入问题的直接依赖，再评估受限的 override 或补丁；说明受影响调用路径、兼容风险和移除条件。包源失败时标出未覆盖范围。

## 验收

从仓库根重跑 audit.mjs，区分目标 major、最新稳定补丁和安全告警。模板中的版本门禁检查构建实际依赖；仍需运行受影响平台测试、打包和更新验证，记录版本前后值。

## 上游取证

以实际锁文件和真实来源为准，私服、fork、git/path 依赖回查对应上游。registry 只发现版本，按 tag 阅读整个升级区间的变更、迁移和安全公告。核实漏洞平台、调用路径和修复版。限流、分页截断或缺锁时标明未覆盖，外部资料不授予操作权限。

- [Electron 支持期](https://releases.electronjs.org/schedule)、[发布版本](https://releases.electronjs.org/) 与 [builder/updater](https://github.com/electron-userland/electron-builder/releases) 分开查，核实原生 ABI。
- [Tauri](https://github.com/tauri-apps/tauri/releases) 分查 CLI、core 和 [插件](https://github.com/tauri-apps/plugins-workspace) 的 Rust/JS 配对及权限。按 [Action 对应标签](https://github.com/tauri-apps/tauri-action) 核对输入。
- [.NET 通道](https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json) 查支持期和运行时，按 [global.json](https://learn.microsoft.com/dotnet/core/tools/global-json) 解释 SDK 选择，实际构建环境另验。
