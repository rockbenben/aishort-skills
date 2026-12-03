# Shell 集成、输入与登录启动

## 要启动的应用没有 exe 路径，也没有快捷方式

打包 / Store 应用可能没有可直接选择的 exe 或快捷方式。应用选择器还需考虑 AUMID。

它们能被 `ShellExecute` 启动，写法是 `shell:AppsFolder\<AUMID>`。名字和 AUMID 从 shell 命名空间里枚举：

```csharp
dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
foreach (dynamic item in shell.NameSpace("shell:AppsFolder").Items())
{
    string name = item.Name;      // 显示名
    string aumid = item.Path;     // 打包应用形如 Family!AppId
}
```

三个实际会咬人的细节：

- **先扫 `.lnk`、后补 AppsFolder，顺序不能反。** 经典程序两边都有，而快捷方式带着参数、工作目录和图标，比一串 AUMID 完整得多；反过来几百个经典程序会被 AUMID 版本先占住名字。按显示名去重即可，AppsFolder 只补那些 `.lnk` 里没有的。
- **AppsFolder 里混着 `.url` 条目**，它们的「AUMID」本身就是一条网址。套上 `shell:AppsFolder\` 前缀只会做出一个打不开的目标；含 `://` 就原样当网址用。
- **这串东西不是路径也不是 URL**：`Path.IsPathRooted` 认不出（冒号在第 6 位不是第 2 位），从它也推导不出进程名——所以「已在运行则激活窗口」这类优化会自动空转，正好是想要的。

顺带一提，执行侧本来就没有后缀白名单：`UseShellExecute = true` 意味着凡是资源管理器双击能打开的都能开（exe、bat、lnk、文档、文件夹、`ms-settings:` 这类协议、有关联的脚本）。唯一需要特判的是 `.ps1`——它的默认关联是**编辑**不是运行，直接 ShellExecute 会打开记事本，得显式 `powershell.exe -File`。所以「支持的后缀太少」这种反馈，多半问题不在后缀。

## 整个桌面点不动，只有杀掉桌面窗口管理器才恢复

全屏置顶覆盖窗所属的 UI 线程挂起时，系统 ghost window 可能改变点击穿透行为。先用窗口枚举确认输入被哪一层拦截，不把关闭 `dwm.exe` 当作常规排障步骤。

优先避免阻塞覆盖窗线程。确需 `DisableProcessWindowsGhosting()` 时，了解它对整个进程且不可逆的影响，并在生产和自检的覆盖窗创建前统一初始化。验证真实执行顺序，不要求调用必须写在同一个文件；公共初始化函数同样有效。自检侧隔离见 `dev-switches.md`「harness 初始化与副作用」，全局输入钩子测试见同页对应小节。

## 右键菜单和外壳扩展项显示 Windows 默认白纸图标

症状：应用各窗口在运行时任务栏显示正常、窗口左上角图标也对，但是在 Windows 资源管理器右键扩展菜单项（Shell Context Menu，如「加入暂存」）、发送到菜单（SendTo）、或者未固定的外部快捷方式上，却显示为 Windows 默认的通用白纸程序图标。

Explorer 读取 EXE 的 Win32 PE 图标，XAML 窗口 Icon 不会补上该资源。配置及验证统一见[应用原生图标](project-setup.md#应用原生图标)，安装器图标见 [Inno 配置](project-setup.md#inno-setup-6-最佳实践配置要点)；同时核对 Shell 注册的实际图标路径。

## 提取文件原生图标卡死 UI 线程并泄漏 GDI 句柄

症状：文件列表或暂存架需要展示每个文件的 Windows 原生图标（真实关联的 Word、Excel、VS Code、PDF 等）。使用 Win32 `SHGetFileInfo(filePath, ...)` 提取图标时，遇到深层网络路径、离线 U 盘、只读受限或大文件时，UI 线程出现明显顿挫甚至数秒无响应；运行数天后程序更可能由于 GDI 句柄耗尽崩溃。

根因：
1. `SHGetFileInfo` 默认会尝试真实访问磁盘以获取属性，带来同步磁盘/网络 I/O 阻塞；
2. 提取出来的 Win32 原生 `HICON`（句柄）通过 `Imaging.CreateBitmapSourceFromHIcon` 转换为 WPF 位图后，若未显式调用 `DestroyIcon`，会造成底层 GDI/USER 句柄泄漏（Windows 单进程上限为 10,000 个）。

改法：采用合成虚拟路径并加上标志 `SHGFI_USEFILEATTRIBUTES` 配合 `FILE_ATTRIBUTE_NORMAL`。此标志让 Shell 按提供的文件属性查关联图标，目标文件可以不存在。首次加载图标和 Shell 扩展仍可能耗时，在后台线程查询并缓存结果。在 `finally` 中销毁句柄并 `Freeze()` 缓存位图：

```csharp
[DllImport("shell32.dll", CharSet = CharSet.Auto)]
static extern IntPtr SHGetFileInfo(string pszPath, uint dwFileAttributes, ref SHFILEINFO psfi, uint cbFileInfo, uint uFlags);

[DllImport("user32.dll", SetLastError = true)]
static extern bool DestroyIcon(IntPtr hIcon);

const uint SHGFI_ICON = 0x000000100;
const uint SHGFI_SMALLICON = 0x000000001;
const uint SHGFI_USEFILEATTRIBUTES = 0x000000010;
const uint FILE_ATTRIBUTE_NORMAL = 0x00000080;

private static readonly ConcurrentDictionary<string, ImageSource> _cache = new(StringComparer.OrdinalIgnoreCase);

public static ImageSource GetIconForExtension(string ext)
{
    if (string.IsNullOrWhiteSpace(ext)) ext = ".dat";
    return _cache.GetOrAdd(ext, static extension =>
    {
        var shinfo = new SHFILEINFO();
        IntPtr hImg = SHGetFileInfo("dummy" + extension, FILE_ATTRIBUTE_NORMAL, ref shinfo,
            (uint)Marshal.SizeOf(shinfo), SHGFI_ICON | SHGFI_SMALLICON | SHGFI_USEFILEATTRIBUTES);
        if (hImg == IntPtr.Zero || shinfo.hIcon == IntPtr.Zero) return FallbackIcon;
        try
        {
            var bs = Imaging.CreateBitmapSourceFromHIcon(shinfo.hIcon, Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions());
            bs.Freeze(); // 冻结位图以便安全跨线程共享
            return bs;
        }
        finally
        {
            DestroyIcon(shinfo.hIcon); // 彻底杜绝 Win32 GDI 句柄泄漏
        }
    });
}
```

## 全局热键长按疯狂连发与按键穿透（MOD_NOREPEAT 与按键录制盒）

症状：
1. **长按连发**：用户按住全局热键（如 <kbd>Win</kbd>+<kbd>Alt</kbd>+<kbd>S</kbd>）不松手时，系统按键重复触发，导致浮动小窗疯狂交替开闭闪烁，甚至热键中的字符键（如 S）被当作普通字符打入了当前活动的应用中。
2. **手动输入体验差**：设置界面用普通的 `TextBox` 让用户手打快捷键字符串，极易因空格、大小写、键名拼写错误（如 `Ctrl` vs `Control`）导致静默注册失败。

根因：
1. Win32 `RegisterHotKey` 默认在按键按住时持续发送 `WM_HOTKEY` 消息；
2. 普通文本框无法感知原始 Virtual Key 与修饰键组合状态。

改法：
1. 注册 Win32 热键时加入 `MOD_NOREPEAT = 0x4000` 标志位，由 Windows 内核直接抑制长按重复触发：

```csharp
const uint MOD_NOREPEAT = 0x4000;
RegisterHotKey(hwnd, id, modifiers | MOD_NOREPEAT, vk);
```

2. 编写专用交互式录制控件 `HotkeyBox : Control`：通过 `PreviewKeyDown` 拦截原始 `KeyEventArgs` 并设 `e.Handled = true`；提取 `Keyboard.Modifiers` 并针对 `Key.System` 获取 `e.SystemKey`，支持按 <kbd>Esc</kbd> 取消录制、按 <kbd>Backspace</kbd>/<kbd>Delete</kbd> 清除，标准化序列化为统一格式（如 `Win+Alt+S`）。

## 启用全局监听后，前台程序收到的普通输入改变
在另一个接收窗口分别关闭、开启监听，输入同一组未绑定按键，比较最终生成的字符。例如捷克键盘的死键组合应得到相同的 Š。涉及鼠标事件补发时，让用户在补发期间按右键或中键，核对接收窗口仍收到该次点击。明确绑定并应被消费的组合，另外验其约定行为。

## 升级后已解绑的快捷键又出现，或改绑后仍触发旧动作

分别加载三份旧配置。缺少绑定字段时走该版本的迁移规则，显式解绑时保留空位，已有自定义绑定时保留用户选择。另用全新配置核对出厂默认值。

在同一快捷键作用域内，把已绑定的组合用项目接受的另一种写法（如 `Control+K` 与 `Ctrl+K`）改绑给新动作。保存并重启后实际按键，确认只触发新动作，原动作已解绑。再尝试录入无效组合，确认已有的有效绑定仍可用。

## 切换开机启动方式后，设置和系统实际状态不一致

本应用普通／管理员自启切换，统一按 [注册交互式管理员任务](startup.md#注册交互式管理员任务) 检查事务、系统回读、取消与回滚；模板结果映射见 [接入步骤](startup-template.md#接入步骤)。

接管外部启动项到自己的启动清单时，先确认清单真正保存成功，再禁用原项；`void Save()` 返回并不能证明落盘成功。禁用失败时撤销本次新增或启用变更，保存回滚结果；回滚保存也失败时如实报告。按启动类型、目标、参数和工作目录判断等价，避免把同一程序的不同启动方式吞成一条。

## 提权重试进程在跑，却没有可操作的确认框

先用阶段日志区分：是否取得管理员令牌、是否读到待确认范围、是否显示确认框、是否取消或完成。进程存活和 `RunAs` 启动成功都不能证明确认框可操作。

- **独立确认框的启动时序**：没有主窗口的 helper 若在早期 `OnStartup` 里直接进入异步／模态流程而卡住，可把这段工作排到 Dispatcher 消息循环启动后执行；例如使用 `BeginInvoke` / `ApplicationIdle` 调度。核对应用的 ShutdownMode，完成或取消后显式结束 helper；不要为了单条分支改掉整个应用的窗口生命周期。
- **没有 owner，也没有任务栏入口**：检查 ownerless 对话框的 `ShowInTaskbar`，以及另一个置顶窗口是否盖住了按钮。独立提权确认框可以显示任务栏入口；不要因此让所有普通工具窗都进任务栏。窗口可被枚举或截图，不代表当前自动化进程有能力向高权限窗口发送输入；点击无响应时交由用户操作，再核对结果。
- **提权后读到另一个数据库**：不要假设 RunAs 子进程会沿用父进程的数据目录环境。需要共享隔离数据目录时，由启动器明确传递必要参数，子进程在创建路径、设置和服务之前验证并应用。使用 `ArgumentList`，兼容旧变量名时统一处理空白值；限制专用参数只在相应 helper 模式生效。不要把父进程的全部命令行或环境不加区分地转发。

文件写回类提权重试还有一个授权边界：确认窗口显示的目标路径、动作、内容摘要应来自冻结的条目集合；批准后再核对历史记录没有改变，并校验实际写入字节。不要只凭一个操作 ID，在用户确认后重新查询并执行扩大了的失败列表。按产品权限边界决定读取和备份目标内容的时机。取消时不执行重试业务写入。实际验证方法见 `dev-switches.md`「人工交互验收」。

## 普通权限主进程中检测管理员身份永远返回 False（UAC 分割令牌）

设置页在弹出 UAC 前就认定本地管理员是标准用户：先区分账户资格与当前进程权限。令牌判断及模板复用入口见 [账户资格与当前权限](startup.md#账户资格与当前权限)。

## 开机提权自启错误拦截非 Program Files 路径（将推荐部署误当成平台硬性要求）

便携／自定义目录被 `StartsWith(ProgramFiles)` 或 ACL 前置校验拒绝，且尚未调用任务 API：按 [路径策略](startup.md#选择权限与部署方式) 核对产品约束与提示文案。
