# 桌面整体验收

从用户指定的路径或当前仓库开始，按[操作范围](../SKILL.md#任务入口)确定本次可执行的验证与改动。

建立基线时先找同一实现、包型和版本的既有测试或 CI 结果。WPF 的分发和登录集成按 `wpf-desktop` 的「通用方案优先」处理。报告引用已有结果并注明适用版本；本次改变的接入点、已有证据覆盖不到的产品行为或用户明确要求的实机路径才需要补验。仅有 CI 配置时写明已接入该作业，运行结果以对应构建记录为准。

1. **识别应用。** 用应用项目的 `UseWPF` 和实际入口确认 WPF，用 Tauri 配置与 Cargo 清单确认 Tauri，用 Electron 依赖与主进程入口确认 Electron。多应用仓库先查根工作流，再把共享前端、锁文件、工作流 job 和产物归到各宿主。
2. **比较依赖与支持范围。** Tauri／Electron 运行[默认审计](../SKILL.md#审计与证据)，再按[整体依赖升级](upgrade-dependencies.md)核对生产、开发、测试、构建的全部直接依赖和工具链。WPF 从同一仓库另跑 `--dotnet`，按生效的 SDK、TFM、Desktop Runtime、NuGet 解析结果与 CI 核对。WPF 的选版与验证详见本机 `wpf-desktop` 或其[依赖指南](https://github.com/rockbenben/aishort-skills/blob/main/skills/wpf-desktop/references/upgrade-dependencies.md)。结合锁定的传递依赖及适用公告，识别受影响的直接依赖和平台。
3. **建立基线并实施。** 用[验证矩阵](verification-performance.md#最小验证矩阵)记录原版本的构建、运行、打包、更新与系统集成证据。允许实施时，按兼容组合更新依赖、锁文件与相关 CI，修复可复现的问题。性能改动保留[同条件测量](verification-performance.md#性能测量约定)。架构或产品行为的大幅调整列作建议。
4. **走通用户路径。** 复测受改动影响的正常入口及实际发行包。允许启动且能隔离用户数据时，按[默认界面范围](../SKILL.md#验证与交付)在实际宿主走一遍主要任务，记录操作结果，按需为各独立界面留一张代表图。同时使用多个桌面技能时复用同一组截图。窄窗、不同主题等场景按任务需要补验，界面检查可参考本机 `desktop-app-style` 或[共享样式指南](https://github.com/rockbenben/aishort-skills/blob/main/skills/desktop-app-style/SKILL.md)。遇到缺平台、工具链或兼容性阻碍时，继续能独立完成的部分。
5. **逐应用交付。** 分别说明依赖与安全、构建与测试、打包与更新、系统集成、界面与交互、性能。列出关键依赖原版、候选版、实际采用版，以及改动、证据和待验条件。缺少测量时说明所需基线。
