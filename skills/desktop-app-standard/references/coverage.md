# 规则覆盖与人工复核

优先使用[文件采集](collection.md)及[运行采集](electron-collection.md)。lockInstalled 只对照锁和安装目录，artifact 只对照发布摘要和实际文件。完整升级策略、运行身份和烟测另验。

在应用根运行 `node "{SKILL_DIR}/scripts/check-evidence.mjs" evidence.json`。输入为 UTF-8 非空数组，每项包含 `kind`、可定位场景的 `id` 及对应字段。按[字段样例](../templates/evidence.example.json)摘取适用行，用实际值替换。路径相对工作目录，文件名由项目指定。仅使用可信输入，检查器会读取指定路径。示例中的产物、配置、目录和读数都是回归样本，不构成验收记录。

退出 0 仅代表所给记录通过。约束不满足或引用的文件不可读返回 1，容器格式或类型错误返回 2。命令不会发布、安装、执行项目脚本或核实记录来源。CI 需按项目实际承诺指定必测场景。缺少环境、平台、测量或历史版本时记录待验，不要补造字段。

CI 可在文件名后加 `--require package,upgrade`，缺少列出的任一 kind 返回 1，未知类型返回 2。请按应用和平台分开运行，避免其他应用的同类记录掩盖缺项。

## 检查入口

下表中的记录名对应 [check-evidence.mjs](../scripts/check-evidence.mjs)。[正反例](../tests/evidence.test.mjs)使用临时项目、独立文件和变异数据。工作流检查使用 [check-workflow.mjs](../scripts/check-workflow.mjs) 与[模板变异测试](../tests/workflow-gate.test.mjs)，项目扫描使用 [audit.mjs](../scripts/audit.mjs)。用 `--list-ci-rules` 查看静态工作流候选，完整回归见[入口](../SKILL.md#审计与证据)。

| 来源与主题 | 可运行的检查和输入 | 人工或环境判断及原因 |
| --- | --- | --- |
| SKILL.md 任务入口、审计与证据、整体验收、验证交付；desktop-acceptance.md 识别、基线、路径、逐应用交付 | audit 区分应用、锁和工作流归属，WPF 另跑 --dotnet。package 对照本批摘要、平台、架构、版本、退出码和非零通过数。upgrade 对照旧版到目标版和重开数据 | 用户授权、读写范围、测试是否代表用户任务取决于实际需求。用新用户及真实历史数据分别操作，记录样例来源、界面反馈、未覆盖项和本轮改动。跨工具的同一证据人工归并 |
| adopt-checklist.md 按使用面筛选、采用新能力；upgrade-dependencies.md 已用组件、目标、解析、告警、验收、上游取证；version-targets.json | audit 的 inventory、支持窗口、变更与配对，发布模板的实际 major 门禁。version 每个依赖分别对照锁定、安装和目标值，偏离需 reason 和 revisitWhen。plugin 对 core 比较 major/minor，其他官方插件比较精确版本 | 根据项目声明、fork、私服、预发布通道、锁版、传递依赖和最新官方公告确定目标及影响路径。依赖名不证明使用面、补丁适用、原生调用、旧凭证可读或实验 API 可采用 |
| bootstrap.md 选型、脚手架、安全、更新、版本来源、复制、首次发布及适配工作流 | template 检查默认布局的三个助手文件存在且非空、版本目标表一致。tauri 检查生效配置。check-workflow 核对单份工作流和真实锁文件。audit 检查 Electron 下载、版本和缓存线索 | Forge、商店、手动更新及多应用路径各异。需核实生成器、实际命令、入口和 hooks；文件存在不证明被调用。执行干净安装、构建、首次启动及升级 |
| bootstrap.md 发布入口、版本与重跑、无在线更新、发布验收；ci-traps.md 模板、分发、覆盖、权限、索引 | check-workflow 检查模板 PR 只读与 secrets、包管理器、审计退出、发版标签、定版、测试、提交、串行、草稿、单一公开步骤。release-version、release-state、release-assets、checksums 脚本执行对应模板约束。delivery 对照提交、版本、架构和独立下载文件与本地包的 SHA256，拒绝同一文件和空包 | 仅直接模板结构可套严格模式。动态表达式、复用工作流、运行权限、组织策略、部分重跑、远端 Latest 及真实客户端送达要查平台记录。离线产品需确认无存量在线客户端再移除依赖 |
| house-style.md 优先级、框架、平台与产物、工具链、依赖与 Action、重新评估 | audit 检查策略、平台、支持期、引擎和 Action。delivery-checks --installer 检查实际合并的 NSIS 语言。native 核对需在对应架构重建的模块、加载架构和 ABI | 判断项目例外、等效实现、渠道支持及重新评估时点。真实安装和卸载文案、系统语言、原生资源、ASAR 及预览副作用需隔离系统实测 |
| house-style.md 通用方案、配置读写、可选状态、暂存 | protected 提供读取失败前 SHA256 和每次保存后的摘要、写入次数。settings 提供旧值、顶层修改、删除字段与重开值。migration 在统计锁定时对照行为配置，解锁后核对旧计数加新增及再次启动。cleanup 提供清理后逐项状态和自有剩余字节 | 从真实旧格式生成样本，人工确定迁移语义、保留期、归属和协议完成点。active、paste、expired、foreign 分别表示传输中、仍支持粘贴、到期可删、非自有 |
| house-style.md 窗口、托盘、应用默认体验、签名、版本与发布、winget | window 检查普通边界、最小化保存、恢复工作区和事件顺序。login 对照默认、请求、系统、设置重开和托盘。lifecycle 核对重复唤起、关闭后回调与句柄。telemetry 对照声明、同意和首发时间。winget 检查单提交方、最终 HTTPS 地址、实测静默参数、退出码和安装器摘要 | 需判定关闭约定、是否真实同意、系统登录是否触发、证书身份、公证、未签名风险提示和用户升级通路。分别查 PR、合并、索引和终端升级 |
| electron.md 支持与依赖、安全基线、支持窗口、并行验收 | electron 输入每个生产窗口实际 webPreferences、安全策略、调试状态及包内 CI 凭据次数。permission 核对捕获请求与检查事件和未知请求拒绝。external 限可信 HTTPS 来源，ipc 核对已执行命令及来源。parallel 对照独立回环端口、服务和重启回读 | 按具体版本验 preload、fuses、safeStorage 后端、IPC 参数及权限、导航、深链和 CSP 有效性。自定义协议需项目白名单。测试副本与正式包差异需说明 |
| electron.md 打包协议、标题栏、图标、更新分发、多平台 | appUpdate 读取包中 app-update.yml 对照 provider、channel 和静态凭据。audit 查 macOS ZIP、Windows 目标、清单及签名线索。titlebar 比较可放置矩形和点击计数。identity 比较进程、窗口及快捷方式 ID、路径、升级前后安装身份 | 旧客户端兼容、Forge/Squirrel/MSIX、商店、私有源鉴权、断点续传、便携替换和真实签名按渠道确认。核验实际 blockmap、清单架构和终端下载。最终图标由系统绘制 |
| tauri.md 配套、安全体验、2.12 迁移、插件变更 | rust 比较实测稳定工具链、所有 crate 的 MSRV 和 2.12 兼容约束。audit 与 plugin 检查解析版本。tauri 读取合并后的 JSON，核对 CSP 非空、标识和旧公钥、可选新项目版本来源及离线 Windows 安装模式 | 按目标版本核实支持范围。capability 最小授权、插件初始化、Rust 规范化路径、实际调用、最低 WebView、权限事件、资源关闭与私有 API 由真实功能决定 |
| tauri.md 标题栏、任务栏、自动更新、多平台 | titlebar、identity、delivery。tauri 的 mode 为 online、v1Compatible 或已彻底移除更新的 manual。在线模式核对 HTTPS、非空公钥与产物模式。release-assets 校验 feed、平台及签名文件。check-workflow 核对共享 feed 串行及上传 | 公钥格式、真实验签、密钥桥接、动态服务 204、平台专用键、安装前未保存数据及 UNK/NSS 差异需要具体协议与包。验证每种架构实际构建和运行 |
| report-and-baseline.md 按任务交付、事实与推断、基线、定期、多项目 | audit 保留覆盖缺口和退出状态，review-baseline 限制在线完整报告、拒绝覆盖和格式错误。check-workflow 识别直接吞掉审计结果的步骤 | 人工确认已审阅内容、判断推断、授权和报告载体，按各应用保留理由和复查条件。定期频率由用户决定 |
| verification-performance.md 执行前、验证矩阵、更新方式、Windows 图标 | isolated 对现存目录求真实路径，排除与正式目录重叠。invalidProfile 检查缺参、别名等启动未产生存储、转发及注册。testRun 校验入队、限时完成和结果。channel 对照目标页面，updateFailure 区分无更新、失败及缺包，upgrade、package、identity 核对实测值 | 不能从编译证明设备操作、网络故障恢复、用户文件和安装权限真实状态。测试入口隔离与系统隔离分别确认。图标需按受影响的快捷方式、固定项及缩放观察 |
| verification-performance.md 同步与断网、测量、候选优化 | webdav 检查条件头和读到的强 ETag。sync 对照两份合并结果、失败记账、重试上限和写入不明后重读，304 快路径须先提交。performance 对照硬件、OS、电源、构建条件、数据、路径、缓存、触发点、终点、单位、原始样本和样本数。进程指标要求整树 | 条件头不证明服务端原子执行。锁协议、真实设备、断网注入、缓存和解密需端到端复现。分开报告首次准备、冷热启动、常驻唤醒、磁盘及内存。尾延迟样本量、瓶颈归因和取舍需人工判断 |
| workflow-examples.md 五个工作流示例 | 相同的模板约束走 check-workflow，真实项目候选走 audit | 示例是历史参考，各项目审批、工具链和上传策略不同，不据此强制采用 |
| 异步凭证存储 | storage 核对获准的加密后端，拒绝 basic_text、同步调用、明文回退及失败误报成功 | 需在目标系统验证实际密钥保护和后端可用性 |
| Tauri 本地窗口授权 | capability 读取单份 UTF-8 JSON，对照获准窗口、权限标识和指定命令的 allow、deny | 需按业务确定最小授权，另核通配符、远端和多份配置合并后的有效权限 |
| 动态更新及同格式安装 | noUpdate 核对 204 后显示已是最新且无下载、安装或报错。handoff 核对安装包格式、验证先于安装、未保存编辑清零，nsis 仅用于 Windows 的 nsis 安装 | 需核实真实服务响应、验签链、编辑内容恢复和跨格式迁移 |
| WebDAV 锁路径 | lock 对照获取与写入的锁标识、有效期和并发写入被拒绝的次数。只提供脱敏后的等值标识 | 需在实际服务端验证原子性、锁续期及网络异常 |

## 输入边界

时间使用同一时钟，矩形为同一坐标系的左、上、右、下。事件只保留样例涉及的事件，sync 另接受 decryptFailed，304-fast 仅指跳过本地重验的路径。updateFailure 的 result 与 feedback 对应 current/current、queryFailed/error、missingAsset/unavailable、invalidSignature/error、offline/error。performance 的 rss、workingSet、private、cpu 使用 scope 为 processTree。不要在输入中附真实密钥、凭证或用户隐私数据。
