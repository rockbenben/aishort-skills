# 离线采集

在已安装依赖的应用根用 Node.js 22.13+ 和 PowerShell 7.4+（或 Bash）运行。只读指定的可信文件，不执行项目脚本。每次用独立输出文件，采集失败退出 2，不输出部分结果。采集成功仅表示取得输入，随后调用检查器才会判断约束。

```powershell
$skill = "{SKILL_DIR}"
node "$skill/scripts/collect.mjs" project --mode online > project.json
if ($LASTEXITCODE) { exit $LASTEXITCODE }
node "$skill/scripts/check-evidence.mjs" project.json --require tauri,plugin
```

按目标替换必测类型。其余命令将上例的 `project --mode online` 换为以下参数。不要把输出重定向到任何输入文件。

| 参数 | 自动获取的记录及边界 |
| --- | --- |
| `project` | 从 package.json 的直接依赖、同目录唯一的 npm、pnpm、Yarn 或文本 Bun 锁、node_modules 中对应的 package.json 读取稳定版，生成 lockInstalled。Tauri API 和插件另从 src-tauri/Cargo.lock 取配对版本生成 plugin。多版本 crate、缺少安装目录或不支持的锁会失败。工作区共享锁用 audit 补查。 |
| `project --previous ../prior --cargo Cargo.lock --mode online --offline` | 上一份项目有同名依赖且当前声明精确版本时，生成 version 代替 lockInstalled，目标取声明值。对比前后 src-tauri/tauri.conf.json 的身份与公钥。--cargo 指定当前 Rust 锁。--config 指定当前合并配置。--offline 要求离线 WebView，--new 要求新项目版本来源。模式可选 online、manual、v1Compatible。省略时按更新插件与配置推断，无法识别整套更新配置被删除，CI 应传入独立策略。 |
| `project --builder electron-builder.yml --update out/resources/app-update.yml` | appUpdate 将实际产物与单个 publish 提供方和渠道比较。默认使用 package.json 的 build.publish，自动发现 dist 下 win-unpacked、linux-unpacked 的 resources/app-update.yml。项目有 .github/desktop-version-targets.json 时也采集 template，--stack electron 或 --stack tauri 可强制检查模板。 |
| `capability ../approved/reader.json src-tauri/capabilities/reader.json` | 读取单独核准的本地 capability 基线。对每个指定窗口与带 allow 的授权产生 capability，比较实际文件。基线中的范围随结果保存，仅使用非敏感、适合归档的路径和权限。 |
| `rust metadata.json rustc.txt --modern` | 读取现有 cargo metadata --format-version 1 输出与 rustc --version 文本，采集 rust。--modern 表示不支持 Windows 7，保留该支持要求时改用 --windows7。只统计有 rust_version 声明的包。 |
| `artifact SHA256SUMS.txt "out/My App.exe" out/app.zip` | 对每份文件按文件名匹配唯一 SHA256SUMS 条目，检查器重新计算实际摘要。使用独立可信发布清单。artifact 不证明已安装、启动或通过烟测。 |
| `webdav sync.har` | 从单次串行更新的 HAR 中，按相同 URL 配对成功 GET 或 HEAD 的强 ETag 和 PUT 条件头。仅新建的轨迹加 --create。每次 PUT 消耗前次读取结果。拒绝重复条件头。只处理专用轨迹，原始 HAR 可能含凭证，不要上传。 |
| `lock conflict.har` | 从专用轨迹读取一次有限期 LOCK、相同 URL 一次成功的单令牌 If 写入和锁内其他无令牌 PUT。比较脱敏标识、时序及 423 拒绝结果。按请求开始保守计算到期时间。续租、复杂条件与分布式时钟另验。 |
| `settings before.json expected.json reopened.json` | 比较原始、独立预期和重新打开后的完整设置快照，推导顶层编辑和删除。键名在进程内加密散列，值只输出等价编号。 |
| `upgrade old/package.json package.json installed/package.json old/data.db installed/data.db` | 从旧版、目标、运行安装目录的版本文件和两份静止数据快照自动比较版本与字节保留。仅适用于要求原样保留的文件。安装路径需独立确认，格式迁移另验。 |

HAR 的 ETag 与升级数据用每次运行独立密钥计算 HMAC，仅在同批内可比较。新旧基线、运行目录、操作目标、授权策略及场景覆盖由调用者选择。未提供的运行操作不会推断为零，见[覆盖清单](coverage.md)及[运行采集](electron-collection.md)。
