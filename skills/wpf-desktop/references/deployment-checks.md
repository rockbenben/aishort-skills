# 部署检查

从应用根选择适合项目的命令。仅让 MSBuild 加载可信项目。示例 SDK 和运行时版本替换为构建环境和实际发布值。

```powershell
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-build.ps1" src/App/App.csproj
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-manifest.ps1" src/App/app.manifest
node "{SKILL_DIR}/scripts/check-project.mjs" .github/workflows/ci.yml
node "{SKILL_DIR}/scripts/check-deployment.mjs" installer expanded.iss .desktop-policy.json
node "{SKILL_DIR}/scripts/check-deployment.mjs" packages vulnerable.json
node "{SKILL_DIR}/scripts/check-deployment.mjs" packages outdated.json
node "{SKILL_DIR}/scripts/check-deployment.mjs" runtime releases.json 10.0.400 10.0.10
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-startup.ps1" -Report readback.json
node "{SKILL_DIR}/scripts/check-deployment.mjs" trace deployment-trace.json
```

- 构建按需加 -Profiles、-Template 和 -Mtp。实际嵌入清单、SDK 选择及 DPI 另验。[工作流](github-actions.md)自定义步骤需人工追踪。
- installer 使用 ISPP 展开的 UTF-8 脚本。packages 使用完整的漏洞和过期查询 JSON，先确认还原和包源查询成功。
- 自启报告在临时目录还原 TaskScheduler，内容留在本地。仅确认不存在的项填 null。管理员提供任务名和 XML。普通启动如未提供 Approval，只能核对登记。实际登录另验。

```json
[
  {"Options":{"AppId":"Example.App","ExecutableName":"App.exe"},"Executable":"C:\\示例\\App.exe","Sid":"S-1-5-21-111-222-333-1001","Mode":"plain","TaskName":null,"TaskXml":null,"Run":"\"C:\\示例\\App.exe\" --tray","LegacyRun":null,"Shortcut":null}
]
```

## 部署事件

按[部署测试](../tests/deployment.test.mjs)替换下面的实测数据，按场景提交。窗口记录另见[项目采集](collection.md)。

```json
[
  {"kind":"startup","state":"confirmed","action":"repair","mode":"admin","delay":3,"dirty":false,"needsRepair":true,"repairEnabled":true,"operations":["Repair"],"helperCalls":1,"outcome":"Applied","confirmed":"admin","confirmedDelay":3,"preferenceAfter":"admin"},
  {"kind":"update","local":"1.0.0","remote":"1.0.0","arch":"x64","prompt":false},
  {"kind":"cache","events":["marker","verified","executable","hit"]}
]
```
