# 自动采集并检查

在应用仓库中用 PowerShell 7.4+、Node.js 22+ 执行。按项目替换路径、控件名和预期值。命令直接采集并检查，不启动应用、安装更新或写自启项。只读任务优先使用已有导出，先核对下列命令的构建、还原与联网要求。

```powershell
$dir = '{SKILL_DIR}'
pwsh -NoProfile -File "$dir/scripts/collect.ps1" pill MainWindow.xaml -Name StatusTag
pwsh -NoProfile -File "$dir/scripts/collect.ps1" comparison before.trx -After after.trx
pwsh -NoProfile -File "$dir/scripts/collect.ps1" packages src/App.csproj
pwsh -NoProfile -File "$dir/scripts/collect.ps1" runtime publish/App.runtimeconfig.json -Release releases.json
pwsh -NoProfile -File "$dir/scripts/collect.ps1" archive installed/App.deps.json -Release release.json -Asset App-v1.2.0-win-arm64.zip
pwsh -NoProfile -File "$dir/scripts/check-startup.ps1" -Executable publish/App.exe -AppId Example.App -Mode plain
```

- pill 静态读取具名 Border 的 Width、Height、单值 CornerRadius 及其与直接子 TextBlock 的 VerticalAlignment。仅用于字面量。样式、绑定、实际渲染另测。
- comparison 从两份完整单机 TRX 提取用例名、机器名、执行与失败计数。要求同一批用例、前组复现、后组全通过。还要控制 DPI、系统与数据差异。
- packages 对单个已还原的受信项目用 .NET 10 依次运行清单、漏洞与过时查询，包含传递包。会执行 MSBuild 并查询配置的包源。过滤结果只有项目路径时从未过滤清单恢复框架名。无安全数据的源不能证明没有漏洞。
- runtime 将当前目录实际选中的 dotnet SDK 及自包含产物中两个 includedFrameworks 版本与微软 .NET 10 通道原始 releases.json 比较。在构建同一环境执行，历史构建的 SDK 另查日志。
- archive 将已安装版本的 deps 项目名、版本、RID 与 GitHub 单个 Release API 原始响应中的 tag_name、assets 名称和 digest 对照，验证本地 ZIP 的 SHA256。仅适用于同名项目及稳定版，缺少独立摘要时失败。需另核来源可信度及客户端是否提示更新。
- 自启直接读取当前 Windows SID、任务 XML、HKCU Run、启动目录快捷方式。按应用约定指定 off、plain 或 admin，可附 -LegacyRunValueName、-TrayArguments、-PlainArguments、-LogonDelaySeconds 或 -UseStartupShortcut。保留 [已有报告](deployment-checks.md#文件与系统导出) 模式。检查要求模板命名和 .NET 10 还原依赖，实际登录触发另验。
- 正在运行的窗口用[窗口采集](native-window.md)。已有资源、TRX、截图和交互记录见[文件与实测检查](coverage.md)，包报告与部署事件见[部署检查](deployment-checks.md)。内部事件顺序、用户选择、写入次数和跨会话结果需宿主记录。
