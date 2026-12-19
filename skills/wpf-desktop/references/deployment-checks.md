# 构建、交付与自启的独立检查

从目标仓库运行，将 `{SKILL_DIR}` 换为技能安装目录。命令返回非零时查明原因。选用与项目决策相符的模式。开发基线较低、不同架构、产品允许的其他部署策略需单独核实，不能直接据此变更产品。

## 文件与系统导出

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

- `check-build.ps1` 用当前 SDK 和 MSBuild 求值检查 .NET 10、UseWPF 和 Windows 目标。它加载项目与导入文件，仅在受信任项目的构建目录运行，不执行发布。采用模板的四个发布配置时加 `-Profiles`，检查 RID、自包含模式和输出目录冲突。
- `-Template` 适用于普通用户模板，检查构建作用域的 global.json、实际图标路径、清单、发布属性隔离及指定 profile 的单文件配置。`-Mtp` 仅用于 MTP 项目。
- `check-manifest.ps1` 用 PowerShell 7 检查普通用户清单中的 asInvoker、uiAccess=false 和优先 PerMonitorV2。实际嵌入内容和窗口 DPI 仍需在目标机验证。
- `check-project.mjs` 接受工作流文件或包含 `.github/workflows/ci.yml` 的仓库目录。它按[发布模板](../templates/ci.yml)检查测试与烟测、签名顺序、同一提交和构件、ARM64 验证及草稿发布。可替换应用名和路径，保留 job 和步骤 ID、脚本名与命令格式。自建工作流、精简架构或其他签名方案按[发布约定](github-actions.md)另验。
- `installer` 读取 ISPP 展开后的 UTF-8 Inno 脚本。按 [Inno 约定](project-setup.md)检查。省略策略路径时采用 compiler:Default.isl。
- `packages` 输入 `dotnet list <项目> package --vulnerable --include-transitive --format json` 和 `--outdated --format json` 各自的原始 JSON。存在更新、漏洞或源诊断即停止供复核。应先确认两次 CLI 成功，未还原、包源不可用均不能报告为已更新。`runtime` 传入微软 .NET 10 通道 releases.json、实际构建 SDK、自包含产物运行时版本，示例数字均需替换。按执行日 UTC 比较最新补丁和支持期。
- `check-startup.ps1 -Report` 读取导出文件。[实时采集](collection.md)改用 `-Executable`。两种模式都在临时目录用 .NET 10 还原 TaskScheduler、调用 [模板](../templates/ElevatedStartup.cs)比较目标应用回读。不会注册任务或执行目标 EXE。以当前 Windows 上存在的绝对路径为准，域账户须可解析。下列字段区分大小写，必须明确报告缺失项为 null。查询失败不得填为不存在。仅适用于模板身份与任务命名。

```json
[
  {"Options":{"AppId":"Example.App","ExecutableName":"App.exe"},"Executable":"C:\\示例\\App.exe","Sid":"S-1-5-21-111-222-333-1001","Mode":"plain","TaskName":null,"TaskXml":null,"Run":"\"C:\\示例\\App.exe\" --tray","LegacyRun":null,"Shortcut":null}
]
```

管理员模式填 `admin`，提供任务全名与导出的 XML 文本，配置非默认延迟时在 Options 填 LogonDelaySeconds。普通自启可在记录顶层用 Approval 提供对应 StartupApproved 二进制值的 Base64。实时采集自动读取，旧报告省略该字段时只能核对登记内容。普通快捷方式填 `plain`、UseStartupShortcut=true、Run=null，Shortcut 只提交 Executable、Arguments、WorkingDirectory。关闭模式填 `off`。输入含账户与路径信息，保留在本地。

## 实测记录

将下面的数组保存为 `deployment-trace.json`，用实际记录替换样例，交给 `check-deployment.mjs trace`。只提交已采集场景，使用 UTF-8 和非空数组。按从零开始的记录编号定位失败。资产文件须非空，路径相对执行目录，仅传受信记录。界面记录使用[另一套字段和检查器](coverage.md#实测输入)。更多正反例见[部署测试](../tests/deployment.test.mjs)。

```json
[
  {"kind":"startup","state":"confirmed","action":"repair","mode":"admin","delay":3,"dirty":false,"needsRepair":true,"repairEnabled":true,"operations":["Repair"],"helperCalls":1,"outcome":"Applied","confirmed":"admin","confirmedDelay":3,"preferenceAfter":"admin"},
  {"kind":"update","local":"1.0.0","remote":"1.0.0","arch":"x64","prompt":false},
  {"kind":"cache","events":["marker","verified","executable","hit"]}
]
```

| 类型 | 取值和验收范围 |
| --- | --- |
| startup | 从同一控件或命令调用取状态 pending、unknown、failed、writing、uncertain 或 confirmed，动作 edit、save、repair、other 或 data。mode 为草稿或已确认的 plain、admin、off。记录实际后端操作序列和 helper 次数。无写入请求时提供 writes、preferenceBefore/After，有草稿时另给 draftAfter.mode 和 delay。成功时比较回读和偏好，失败时比较前后偏好，Uncertain 另查 retryEnabled、restored。 |
| update、archive | 两者都要提供稳定版本 local、remote 和架构 arch。`update` 需要布尔值 prompt，同版和降版不能提示更新。`archive` 必须有新版资产。只要提供 asset，就要同时传 app 和可信 sha256，按 `应用名-v版本-win-架构.zip` 核对自包含包名和本地字节。 |
| cache | 每个事件单独占一个数组元素。提交路径为 download verified extracted executable marker commit，已有缓存为 marker verified executable hit。失败路径见 [检查器](../scripts/check-deployment.mjs)。非命中时提供 stage、destination 的盘符绝对路径。仅核对事件顺序和盘符，真实挂载点及目录原子移动需实测。 |
| uninstall | 对 fresh、覆盖升级分别取样。result 为 cancel、removed 或 cleanupFailed。userFiles 记录哨兵 before/after SHA256，managed 记录 path、present，foreignBefore/After 为其他副本的启动项清单。取消时记录 cleanupCalls，移除后记录 registration 是否残留。 |
| winget | 记录清单 url、实际 assetUrl、下载 file、清单 sha256、scope 与 installedScope（user 或 machine）、静默安装参数数组 args 和 exitCode。 |

## 逐项核对与人工边界

| 来源与主题 | 随包检查 | 还需确认及原因 |
| --- | --- | --- |
| [项目配置](project-setup.md) 首个项目、开发环境、托盘、MVVM、主题、滚动与分栏 | check-build、packages、窗口与托盘回归 | 组件取舍、IDE 支持、服务边界由项目需求决定。真实托盘创建与 Dispose、绑定、运行时换肤、Thumb 拖动与分页、虚拟化、分栏命中和高对比度依赖实际控件模板与设备。 |
| 工程与测试、SDK 固定、MTP、NuGet 锁 | check-build、runtime、packages、check-project | 全解决方案 runner 兼容、SDK 隐式依赖、各 RID 的 locked restore 和测试发现量需要实际包源与构建日志。 |
| 四配置、三轨分发、Inno、原生图标 | check-build、installer、package-release、test-installed-release | 确认例外渠道、历史 AppId、最终图标资源、语言、自定义向导与静默兼容。源文件无法证明编译后登记和显示效果。 |
| [升级](upgrade-dependencies.md) 建议依赖、大版本、NuGet、交付 | runtime、packages 与发布 profile | 解析版本与受支持补丁可比较。是否可迁移、锁版依据、破坏性变更、源映射和阻碍复查条件依赖用户范围、包元数据及实机回归。 |
| [Actions](github-actions.md) 定版、签名、打包、产物验证、运行时、权限、重跑、发布门槛 | check-project、package-release、publish-release、test-release-smoke | 流程检查针对模板格式。证书资格、授权、GitHub 实际 SHA 与下载、运行时和 ARM64 原生加载需实际环境。真实发布有外部副作用。 |
| 发布正文、winget 送达、升级卸载、清理自启、旧日志 | winget、uninstall、test-installed-release、ElevatedStartup.Tests | 说明是否准确、源合并与旧版升级、跨账户 UAC、清理归属及历史日志覆盖要在实际渠道和隔离账户复验。 |
| [打包故障](packaging-issues.md) NETSDK1151、压缩、R2R、体积、版本、XAML | check-build、check-project、package-release、逐窗 smoke | R2R 开销与体积收益需固定硬件缓存实测。清单完整性与文案需对照目标应用的所有窗口和实际发布资产。 |
| 应用内更新、缓存、安装名称 | update、cache、UpdatePackage、installer | 可信摘要来源、HTTP 错误区分、并发互斥、恢复和重试效果需要宿主故障注入。系统列表名称需安装后确认。 |
| [自启](startup.md) 设置回读、异步隔离、提交修复、权限部署、账户资格、受保护更新 | startup、check-startup、ElevatedStartup.Tests | 乱序查询与后台 UI 调度由应用驱动。账户资格与令牌不同，ACL 有效权限还依赖父路径、链接和外置代码，不能由路径前缀证明。 |
| 交互任务、语义比较、模板采用、阶段排查、验证结果 | check-startup 比较 SID、动作、触发器、延迟、运行级别、电池、优先级及常驻条件。模板测试覆盖回滚、拒绝及冲突 | 查询实际错误码、任务 DACL、真实登录触发、权限与托盘可操作性必须在对应会话观测。注册回读不能证明已经登录。 |
| [自启模板](startup-template.md) 能力、库边界、接入、配置、隔离验证 | test-startup、ElevatedStartup.Tests、check-startup、startup 检查 Run 长度、快捷方式、同账户、延迟与操作分派 | helper 分流先于应用副作用、长参数与旧版迁移适配、用户取消及提示语义要按实际入口验证。跨进程和账户需要独立环境，模板不触碰真实登录项。 |
