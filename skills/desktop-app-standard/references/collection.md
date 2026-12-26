# 采集与判断

从已安装依赖的应用根用 Node 22.13+、PowerShell 7.4+ 或 Bash 执行。用 `node "{SKILL_DIR}/scripts/collect.mjs" --help` 查选项。选独立输出路径，采集成功后再判定。依应用和平台分别指定必测项。

```powershell
$skill = "{SKILL_DIR}"
node "$skill/scripts/collect.mjs" project --mode online > project.json
if ($LASTEXITCODE) { exit $LASTEXITCODE }
node "$skill/scripts/check-evidence.mjs" project.json --require tauri,plugin
```

纯 Cargo 构建的静态前端项目在含 src-tauri 的目录执行 project。无 package.json 和 JS 锁时只采集 Tauri 配置，必测项用 `--require tauri`。另按实际目标和特性运行 `cargo metadata --locked --format-version 1 --filter-platform x86_64-pc-windows-msvc --features custom-protocol`，配合 rust 模式核对工具链。

用 `check-evidence.mjs --list-kinds` 查规则，[样例](../templates/evidence.example.json)给出输入形状。记录只代表实际提供的场景，缺实测或独立基线时标为待验。时间和坐标系须可比。

| 替换 project 的参数 | 适用边界 |
| --- | --- |
| `project --previous ../prior --config merged.json --mode online` | 既有 Tauri 身份和公钥。更新策略独立指定，手动用 manual，兼容旧协议用 v1Compatible。共享锁另查审计。 |
| `project --builder electron-builder.yml --update out/resources/app-update.yml` | 对照实际 provider 和 channel |
| `capability approved.json actual.json` | 单独批准的窗口权限。合并后范围另验。 |
| `rust metadata.json rustc.txt --modern` | 使用 cargo metadata 和 rustc --version 输出。保留 Windows 7 时用 --windows7。 |
| `artifact SHA256SUMS.txt app.zip` | 使用独立可信摘要 |
| `webdav sync.har` 或 `lock conflict.har` | 串行更新或单次锁冲突。新建用 --create。HAR 可能含凭据，勿上传。 |
| `settings before.json expected.json reopened.json` | 独立预期与重开快照 |
| `upgrade old/package.json package.json installed/package.json old/data.db installed/data.db` | 仅适用于原样保留的数据 |

## Electron 实测

在可信隔离主进程中按[观察模块](../scripts/observe-electron.mjs)接入。等待 loadFile 或 loadURL 成功后用 observeWindow 读取实际窗口与发布文件。主框架仍处于加载状态时最多再等 10 秒，期间主框架重新导航或窗口销毁则放弃本次采集。在对应处理器用 observeIpc 和 observeExternal 核对独立授权列表，用 observeNoUpdate 观察一次更新查询。勿开放调试端口或替换现有监听器。策略摘要、令牌特征和事件计数无法证明完整安全性。

observeIpc 第五参附独立记录的 origin、command、id 和计数，id 对应第六参场景名（默认 ipc-发送方编号）。旧记录缺 binding 仅作历史回放，严格验收用 --require ipc 重采。字段见[样例](../templates/evidence.example.json)。validated 表示正常调用通过参数校验。用独立反例统计 invalidAttempts、rejected 和 invalidEffects，不记录原始参数。核对实际处理器与副作用日志。

真实窗口另设 DESKTOP_TEST_ELECTRON 为可信 Electron 可执行文件的绝对路径，运行 `node --test "{SKILL_DIR}/tests/observe-electron.test.mjs"`。未设置时此项跳过。
