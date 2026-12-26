# 部署检查

从应用根选择适合项目的命令。仅让 MSBuild 加载可信项目。示例 SDK 和运行时版本替换为构建环境和实际发布值。

```powershell
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-build.ps1" src/App/App.csproj
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-manifest.ps1" src/App/app.manifest
node "{SKILL_DIR}/scripts/check-project.mjs" .github/workflows/ci.yml
node "{SKILL_DIR}/scripts/check-deployment.mjs" installer expanded.iss .desktop-policy.json
node "{SKILL_DIR}/scripts/check-deployment.mjs" packages vulnerable.json
node "{SKILL_DIR}/scripts/check-deployment.mjs" packages outdated.json
node "{SKILL_DIR}/scripts/check-deployment.mjs" runtime releases.json 10.0.405 10.0.16
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-startup.ps1" -Report readback.json
node "{SKILL_DIR}/scripts/check-deployment.mjs" trace deployment-trace.json
```

- check-build 默认验证 .NET 10，11 项目加 `-Channel 11`。按需加 -Profiles、-Template 和 -Mtp。-Profiles 检查 win-x64、win-arm64 及对应的 -needs-dotnet10 或 -needs-dotnet11 配置。随附 CI、打包模板和 check-project 仍按 10 LTS 设计，11 的[工作流](github-actions.md)需单独核对。
- runtime 使用目标通道的 releases.json，例如 [11.0](https://builds.dotnet.microsoft.com/dotnet/release-metadata/11.0/releases.json)。按同通道最新 SDK 与运行时配套验收，跨代 SDK 构建旧 TFM 时分开核验两个通道。实际嵌入清单和 DPI 另验。
- installer 使用 ISPP 展开的 UTF-8 脚本。packages 使用完整的漏洞和过期查询 JSON，先确认还原和包源查询成功。
- 自启报告在临时目录还原 TaskScheduler，内容留在本地。仅确认不存在的项填 null。管理员提供任务名和 XML。普通启动如未提供 Approval，只能核对登记。实际登录另验。

```json
[
  {"Options":{"AppId":"Example.App","ExecutableName":"App.exe"},"Executable":"C:\\示例\\App.exe","Sid":"S-1-5-21-111-222-333-1001","Mode":"plain","TaskName":null,"TaskXml":null,"Run":"\"C:\\示例\\App.exe\" --tray","LegacyRun":null,"Shortcut":null}
]
```

## 部署事件

全用户安装在 trace 数组中使用 kind 为 machine 的记录。programFiles 填目标机 x64 Program Files 根目录，executable 填预期安装的 EXE 绝对路径。每次独立测量 before（旧版已启动并保存设置）、upgraded（新版已重开）、removed（卸载已完成）。

- 三个快照都提供 keys、commonShortcut、uninstaller 和 userData。keys 收集当前 HKCU 和 HKLM 两个注册表视图中属于该安装的所有卸载项完整键名，使用 HKEY_LOCAL_MACHINE 等完整根名。commonShortcut 来自公共开始菜单 .lnk 的实际目标，uninstaller 表示卸载程序是否存在，userData 是原样保留的用户文件 SHA-256。
- 前两份快照另填登记 version、实际启动回读 running、安装载荷摘要 payload 及独立发布载荷摘要 expectedPayload。两边使用相同文件清单与摘要算法。卸载后应无登记和公共快捷方式，keys 为空数组，commonShortcut 为 null，remainingManaged 填实测受管残留数量。
- 该检查不执行提权操作，不能从路径推断目录权限或 EXE 架构。另核实际 ACL、PE 架构和安装器日志。当前登录用户的结果不能代表其他账户。

跨账户时使用 kind 为 `crossAccount` 的记录，保留 machine 全部字段，另填提权维护账户 installerSid 和普通账户 userSid。这里使用两个独立的 Windows 本地或域账户。

- 三个快照各增加 other，由普通账户实际采集 sid、admin（应为 false）、hkcuEntries（两视图同应用卸载项总数）及 userData。两个账户预置不同的合成内容，分别计算 SHA-256。升级、卸载后各自复读。
- before 和 upgraded 的 other 还需 processSid（已安装应用 PID 的实际所有者）和 running（该进程回读的版本）。核对公共快捷方式、数据路径与会话号。用同一账户切换提权状态不能证明跨账户运行。
- 另测普通账户保持应用运行或占用受管文件时的升级和卸载，保留占用者 SID、PID、首次操作结果和释放后的重试记录。跨账户和切换登录会话分开报告。

按[部署测试](../tests/deployment.test.mjs)替换下面的实测数据，按场景提交。窗口记录另见[项目采集](collection.md)。

```json
[
  {"kind":"startup","state":"confirmed","action":"repair","mode":"admin","delay":3,"dirty":false,"needsRepair":true,"repairEnabled":true,"operations":["Repair"],"helperCalls":1,"outcome":"Applied","confirmed":"admin","confirmedDelay":3,"preferenceAfter":"admin"},
  {"kind":"update","local":"1.0.0","remote":"1.0.0","arch":"x64","prompt":false},
  {"kind":"cache","events":["marker","verified","executable","hit"]}
]
```
