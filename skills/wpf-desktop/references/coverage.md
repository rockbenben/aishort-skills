# WPF 规则、输入和验收边界

从应用目录运行，替换 `{SKILL_DIR}` 和路径。随包回归仅证明检查器或被测模板的行为。构建配置、包源报告、自启回读与部署事件见[部署检查](deployment-checks.md)。

## 文件检查

优先使用[项目采集](collection.md)或[窗口采集](native-window.md)。已有文件可直接检查。

```powershell
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-files.ps1" resx Resources/Strings.resx -Expected fr,fr-CA,de -Fallback fr-CA -Banned retired.txt
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-files.ps1" trx results/run-123 -Expected net10.0,net10.0-windows -Minimum 1
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-files.ps1" xaml App.xaml -SmokeApp
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-files.ps1" xaml MainWindow.xaml -Expected StatusBadge
pwsh -NoProfile -File "{SKILL_DIR}/scripts/check-files.ps1" shots output -Expected main-de.png,settings-zh.png
```

使用 PowerShell 7.4+。列表用逗号分隔，来源应独立于待查目录。按实际承诺指定语言、TFM 和截图，不能通过枚举现存文件推断。退出非零即不通过。

- **resx** 对完整语言按大小写严格比较键集合。可选 `-Fallback` 列出允许沿 CultureInfo 父级合并的变体，要求在翻译链中收齐键，不能仅靠中性文件兜底。可选 `-Banned` 指向每行一个区分大小写的废弃词。按资源范围使用，不对诊断资源套用界面术语表。
- **trx** 读取每个 `<TFM>/results.trx`，检查宿主错误、执行数下限、完成状态和失败计数。每次用新的结果目录，另核对运行命令退出码、跳过原因和本次应跑数量。MTP 用 [--minimum-expected-tests](dev-switches.md#测试运行与结果判定)。
- **xaml** 分别检查烟测 Application 的 StartupUri 和明确指定的具名胶囊 Border 的半径字面量。后者要求每个值非负且小于 100，适用于采用文档静态阈值的短标签。资源、样式或绑定请用实测的 `pill`。不加载 XAML 对象。
- **shots** 在 Windows 上解码专用输出目录内的 PNG，核对清单、数量和非零像素尺寸。指定平铺文件名，不混放历史图片。图片内容和条件需另核。

## 源码探针与随包回归

仅在 Windows 对受信任的项目运行源码探针。它在临时目录编译并执行指定源码，其他依赖使用随包样例。临时目录不隔离系统权限。

```powershell
node "{SKILL_DIR}/scripts/test-source.mjs" ./src/SettingsFile.cs
node "{SKILL_DIR}/scripts/test-source.mjs" ./src/MySettings.cs SettingsFile.cs
```

文件改名时按第二条命令追加原模板名。支持的模板以 [test-source.mjs](../scripts/test-source.mjs) 的 `cases` 为准。实现需保留模板接口和命名空间，能在探针中独立编译。`SmokeStartup.cs` 使用方法片段。

在 Windows 安装 Node.js 22+、.NET 10 SDK 和 PowerShell 7.4+ 后，运行 `node --test "{SKILL_DIR}/tests/*.test.mjs"` 回归随包模板。非 Windows 会跳过平台用例。

## 实测输入

```powershell
node "{SKILL_DIR}/scripts/check-observations.mjs" run.json --require smoke,layout
```

按本次必测场景替换 `smoke,layout`。部署事件另存为[部署记录](deployment-checks.md#实测记录)，不要混入 `run.json`。

把[逐场景样例](observations.json)作为字段格式，用实际数据替换。只提交已采集场景。UTF-8 JSON 非空数组，每条含类型 `kind`、可定位场景的 `id` 及样例中该类型的字段。每个条件切换单独记录。退出 0 代表提供的记录通过，1 代表约束不满足，2 代表输入无效或缺少 `--require` 中的类型。类型存在不等于覆盖了所有分支。

矩形按左、上、右、下给出，比较前统一坐标。HWND 和 DWM 对比容许 1 物理像素舍入。事件数组记录实际发生的先后次序，按样例名称归一化。时间来自同一单调时钟。快照取独立回读的可比业务字段，排除会自动变化的字段，保留身份和显式清空值。期望值从测试夹具或产品约定独立计算，不得复制实际值。路径、文件摘要和权限记录使用隔离数据。

## 入口与验证

| 来源和场景 | 程序判定 | 仍需人工或真实环境的原因 |
| --- | --- | --- |
| [SKILL.md](../SKILL.md) 任务入口、例外、排障与交付 | [项目与部署](deployment-checks.md)按应用及安装范围核验。兼容模板的实现用[源码探针](#源码探针与随包回归)检查。 | 用户授权、只读范围、历史身份、需求例外、复现步骤及实机证据的适用性依赖任务上下文。MSBuild 和源码探针限受信项目。 |
| [dev-switches](dev-switches.md) 分流与 smoke | `xaml`、`smoke` 和 [烟测脚本](../templates/test-release-smoke.ps1.txt)核对窗口清单、非零尺寸、数据隔离先于服务、布局先于标记、零转发和注册、超时及退出码。windows 的值为宽高。 | 从正常入口确认构造函数、便携模式、备份及懒加载资源均已覆盖，日志缺项不能当成没有副作用。 |
| 布局、定位及双击 | `layout`、`anchor`、`doubleClick` 检查操作区、焦点、真实位移和尺寸变化。未命中行时 row 和 owner 用空串。 | 目标屏、最窄范围、焦点是否真实、锚点是否初始化要在可交互 HWND 上确认。 |
| harness、外部副作用 | `host` 检查共享 STA 与消息泵。仅允许真实控件激活时用 `command`，每种入口独立测一次，repeated 记额外调用数。 | 在实际页面验证接线与授权，人工选择安全的本地依赖。 |
| 分段计时、像素、焦点、外部驱动、间歇故障 | `clock` 检查相邻累计值之差；`focus` 重读两列 TSV，表头为 index、id，索引从零开始；`probe` 核对 PID、控件类型和 DWM 边界来源；`comparison` 排除未复现的对照和不可能的计数。 | 遮挡、采样漏帧、提权边界、真实键盘焦点和样本代表性不能由数值本身证明。手填 `comparison` 允许记录残余失败。[TRX 对照采集](collection.md)另要求修复后全通过。 |
| 人工验收、拖放、恢复、钩子 | `cancel` 对照摘要、修改时间与业务行；`drop` 比较含源和目标层级、摘要及业务记录的快照；`shelf` 核对隐藏、进程和清空；`recovery` 比较各提交边界重启两次后的内容、历史和未决项；`hook` 核对观察模式。 | UAC、Explorer 跨进程接收、真实终止与断电各自证据不同。禁止用单纯抛异常替代强杀；实际吞键测试需交互环境。 |
| STA、冲突、提示及操作切换 | `conflict` 检查草稿和新版磁盘、摘要详情及 Dispatcher 残留；`warning` 校验同步警告所属窗口及回调顺序；`retrySave` 核对重试重读；`editor` 比较解析目标、实际执行及两层取消。 | 资源程序集、是否应弹框、目标对新操作是否有效需了解产品。 |
| 设置与多语言 | `save` 检查只改一项重开及另一入口已刷新；`resx` 检查资源。 | 翻译质量、支持语言列表、区域回退策略和错误措辞需产品确认。 |
| [screenshots](screenshots.md) | `shots` 文件模式配合同名记录检查 PNG、文件名、条件、主题、记录集及预览高度。常规 cap 填 null。 | 需判断是否获准截图、选择代表场景、实际裁切和可操作性。离屏图不能证明工作区计算。 |

## 窗口布局与生命周期

| 来源和场景 | 程序判定 | 仍需人工或真实环境的原因 |
| --- | --- | --- |
| [window-layout](window-layout.md) 副屏、工作区、对话框及历史位置 | 清单、DialogWorkArea 和 WindowBounds 源码探针，`dpi` 比较 HWND 感知模式和封顶值，`layout` 在长正文末尾再采集。 | 实际嵌入清单、不同窗口形态与断开显示器、DPI 切换和 WFO0003 抑制理由依赖应用和设备。 |
| 贴靠及 WindowChrome | `snap` 对照可见 DWM 框；自绘且支持贴靠时 `chrome` 对照命中码、拖动及按键。 | 系统开关、悬停布局和最小可用分区需要真实系统交互。 |
| 标题栏、系统主题与语言 | `theme` 比较系统切换后旧窗、新窗和弹层的有效主题、偏好与订阅释放；`locale` 核对区域值、格式样本及方向。 | DWM 支持情况、实际 HRESULT、图标方向语义、RTL 点击位置和高对比度可辨性依赖环境及视觉。 |
| 长译文与胶囊 | `wrap` 检查实测提示、按钮、视口及最小宽度；`pill` 检查混排行垂直居中、直径不超过高度且小于宽度。 | 样式继承、滚动模板、文本重排或整项换行的适宜性无法从父元素名称确定。 |
| 托盘菜单与跨线程快照 | `tray` 核对首帧、稳定帧、工作区、有效色板、RTL、同步超时及跨线程读取数。超时时 theme 填约定的缓存或默认色板标识。 | 四边任务栏、折叠区、负坐标、高 DPI 需逐环境采集，肉眼闪跳与首帧采样可能有差异。 |
| [window-lifecycle](window-lifecycle.md) 闪白、消失、托盘 ID | 随包 anti-flash 回归检查 cloak 序列。采用前台保护的面板用 `panel` 核对显示期间透明度和切出后隐藏；`trayId` 对照路径与自检身份。 | 区分合成、背景擦除与主动隐藏需要时间线、像素和实际 Explorer 注册。 |
| 首开、重复唤出与索引 | `prelayout`、`timing`、`recycle`、`index` 检查实例、布局时序、回收后内容/选择/读屏名/快捷键、等待及错误路径。 | 分开记录首开、后续中位数和大小数据集。合理缓存行数、优化收益与实际呈现耗时依赖硬件及真实负载。 |
| 单实例、激活、异常和关闭 | `instance` 测转发及交接，`mutex` 测遗弃锁恢复，`activation` 测重试及置顶，`exception` 测三处日志，`nonmodal` 测分层 Esc 与草稿，`reopen` 核对关闭新建、最小化还原和单实例。 | 作用域、异常能否恢复、主动 Shutdown 原因、可否保留即时设置及前台切换归因需审查产品行为。 |

## 数据、Shell 与输入

| 来源和场景 | 程序判定 | 仍需人工或真实环境的原因 |
| --- | --- | --- |
| [data-settings](data-settings.md) 绿色版、扫描、筛选 | `portable` 仅测非根目录便携安装的同级配置及启动目标；`scan` 在注入拒绝访问时检查已取条目、路径原因、不完整标记和去重；`filter` 核对每目录一次和 UI 零探测。 | 联结、循环和权限需真实文件系统，排除范围与真实网络时延由项目确定。 |
| 物化、配置、替换与跨视图 | `export` 的 readyAt 取实际 EndOperation 或保留期终点。SettingsFile 探针检查锁定、旧配置和损坏保护。`replace` 核对持续失败的替换次数、阶段、HRESULT、内存及文件摘要；`rows` 核对重载父关系与执行顺序。 | 保留期、迁移语义、并发合并、短暂共享冲突归因及多个视图的刷新范围需要产品契约。 |
| [shell-input](shell-input.md) 选择器、覆盖窗、图标、Explorer | `launch` 比较目标、类型、参数和工作目录；主动禁用 ghosting 时用 `overlayInit`；`icon` 测未命中、成功、缓存及句柄；`shell` 测 STA、PIDL 和超时标题。 | 快捷方式和 AUMID 等价性、实际 PE 图标、系统关联、Explorer 窗口复用、是否采用进程级策略依赖目标环境。 |
| 路由、热键、输入与锁键 | `command`、`hotkey` 核对 MOD_NOREPEAT、SystemKey、长按、取消与失败回退；`hook` 比较同一接收窗监听前后字符和点击、安装卸载及注入计数。 | 不同键盘布局、权限与杀软反应需实机，锁键 API 取决于是否使用 WinForms。 |
| 自启接管、提权与 UAC | `transfer` 验证落盘后禁用失败并回滚；`helper` 比较数据目录、启动次序与多余参数；`confirmation` 对照冻结清单、展示清单、确认后历史和实际写入。每项含路径、动作与内容摘要。 | 管理员资格、当前令牌、交互式批准、实际登录和路径信任分开验收，见[部署检查](deployment-checks.md)。 |
