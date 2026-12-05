# 启动、窗口与托盘生命周期

## 窗口出现前白闪一下

先区分背景擦除和首帧合成：若白帧发生在 `WM_ERASEBKGND` 之前，修改背景刷无法解决。用像素采样和 `ContentRendered` 时间戳确认阶段。

检查窗口类的实际背景刷；如果已经是 `NULL_BRUSH`，不要继续用替换背景刷处理合成白帧。

若确认是首帧合成白闪，可试在首帧就绪前 cloak，并同时验证激活、隐藏与再次显示：

```csharp
[DllImport("dwmapi.dll")]
static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);
const int DWMWA_CLOAK = 13, DWMWA_CLOAKED = 14;   // 值见官方 DWMWINDOWATTRIBUTE 枚举

// 每个要防白闪的窗口调一次；hwnd 要等 SourceInitialized 之后才非零
static void EnableAntiFlash(Window w)
{
    void Cloak(int on)
    {
        var hwnd = new WindowInteropHelper(w).Handle;
        if (hwnd != IntPtr.Zero) DwmSetWindowAttribute(hwnd, DWMWA_CLOAK, ref on, sizeof(int));
    }
    w.SourceInitialized += (_, _) => Cloak(1);
    w.ContentRendered   += (_, _) => Cloak(0);
}
```

若已看见面板内容又看见底下的窗口，先查[透明度与失焦收起](#面板刚唤出就消失)。无边框透明窗口也可能发生这两种情况。

## 面板刚唤出就消失

在同一次唤出中按时间记录 `Show()`、`IsVisibleChanged`、`Deactivated` 和调用 `Hide()` 的位置，同时读取内容根元素的有效 `Opacity` 与当前前台 HWND。

- 窗口一直可见，但内容透明度从 1 回到 0 时，查入场动画是否在 `Show()` 后才设置起点。即时面板可直接显示最终状态。若需保留渐入，在显示前设置起点，分别复验首次和再次显示。
- 若记录到了 `Hide()`，沿触发它的失焦事件追查。已有前台切换保护的面板，应在 `Show()` 之前启用保护。处理排队的前台变更通知和结束保护时，用 `GetForegroundWindow()` 核对当前前台。复验面板能接收键盘输入，以及用户随即切换到其他应用时仍会按预期收起。

## 改完第一次不闪了，托盘里第二次打开照旧闪

上面那段代码有个前提：**它只对「每次用完就关、下次新建」的窗口成立**。设置窗口、管理器窗口都是这样，每开一次走一遍 `SourceInitialized`。

若托盘窗口通过 `Hide()` 复用同一个 HWND，`SourceInitialized` 只触发一次。先采样确认再次显示时也露出了合成白帧，再调整 cloak 时机。

补法是在窗口隐藏之后重新 cloak，为下一次显示备好。**这段接在上面 `EnableAntiFlash` 的函数体里**——`Cloak` 和 `w` 都是那个函数的局部，单独贴到别处编译不过：

```csharp
w.IsVisibleChanged += (_, e) =>
{
    if (e.NewValue is false) { Cloak(1); return; }   // 隐藏态不参与合成，此时 cloak 不可见
    // 兜底：正常由 ContentRendered 摘掉；万一某次没触发，
    // 卡在 cloak 里的窗口就是「点了托盘没反应」的隐形应用
    w.Dispatcher.BeginInvoke(() => Cloak(0), DispatcherPriority.ContextIdle);
};
```

那个兜底不是洁癖。cloak 的失败方向很不对称：没设上只是白闪照旧，回到修之前；设上没摘掉，应用就彻底隐形，用户只会以为程序坏了。`ContextIdle` 排在 `Render` 和 `Loaded` 之后，正常路径跑到它时 `ContentRendered` 早已摘干净，这一次就是空操作。

验证要连着三态一起看，只测第一次会漏掉这个坑：首次显示 `cloaked=0` → 隐到托盘 `cloaked=1` → 再次显示 `cloaked=0`。读法用 `DWMWA_CLOAKED`（14），注意它的签名是 `out` 不是 `ref`：

```csharp
[DllImport("dwmapi.dll")]
static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int value, int size);
DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out int cloaked, sizeof(int));
```

## 托盘图标不见了，快捷键仍能唤出窗口

1. **按可执行文件路径生成稳定的托盘 GUID。** Windows 会把托盘 GUID 绑定到注册它的 exe 路径。安装版、便携版和预览版共用写死的 GUID 时，换路径运行可能注册失败。使用 H.NotifyIcon 时，可保留 `TaskbarIcon` 默认按进程路径生成的 `Id`，同一路径重启仍可沿用通知区域设置。[微软文档](https://learn.microsoft.com/en-us/windows/win32/api/shellapi/ns-shellapi-notifyicondataw#troubleshooting)
2. **给 `--smoke` 的托盘图标独立 ID。** 自检绕过单实例检查后，仍可能和常驻实例使用同一个 exe。若自检确实要验证托盘注册，在创建图标前为它设置独立 ID，例如用 `TrayIcon.CreateUniqueGuidForProcessPath("smoke")`。从同一路径运行 `--smoke`，确认自检退出后常驻图标仍在且可操作。

## 第一次打开窗口要等一下，之后就很快

分别测量首次布局和复用窗口的打开耗时。若控件模板、主题字典或可视树构造占主要成本，可在应用空闲时预布局；先确认它不会写配置、抢焦点或触发业务操作。

```csharp
// 启动时窗口不显示的那条分支上排一个，ApplicationIdle 保证不和开机任务抢资源
if (!_main.IsVisible)
    Dispatcher.BeginInvoke(WarmMainWindow, DispatcherPriority.ApplicationIdle);

void WarmMainWindow()
{
    // Window.Width/Height 的默认值是 NaN（没在 XAML 里写死尺寸、或用 SizeToContent 的窗口
    // 就是这样），而 UIElement.Measure 明确拒绝 NaN 并抛 InvalidOperationException。
    // 这段跑在每次启动的路径上，直接照抄进一个自适应尺寸的窗口就是启动即崩。
    var w = double.IsNaN(_main.Width) ? _main.RestoreBounds.Width : _main.Width;
    var h = double.IsNaN(_main.Height) ? _main.RestoreBounds.Height : _main.Height;
    if (double.IsNaN(w) || w <= 0) w = _main.MinWidth > 0 ? _main.MinWidth : 800;
    if (double.IsNaN(h) || h <= 0) h = _main.MinHeight > 0 ? _main.MinHeight : 600;
    var size = new Size(w, h);
    _main.Measure(size);
    _main.Arrange(new Rect(new Point(), size));
    _main.UpdateLayout();
}
```

预布局不能保证消除首次 HWND/DWM 呈现成本。用实际开窗路径复测收益，避免为未测出的差异增加离屏渲染步骤。

## 面板重复唤出时随条目数变慢

1. 固定窗口尺寸、行模板和查询，分别用小结果集和大结果集从正常入口反复打开同一窗口。首开单列，其余取中位数。记录查询完成、列表重新绑定、布局完成三个时刻，并统计一次唤出触发几次刷新。`UpdateLayout()` 后的时间戳只能说明布局已完成。报告按键到屏幕呈现的延迟还需要输入与呈现两端的观测。
2. 布局后，在计时区间外遍历索引，数出 `ItemContainerGenerator.ContainerFromIndex(i)` 非空的行容器。采样时保持滚动位置不动。若屏幕只容得下几行，容器数却随总条目同步增长，检查实际生效的 `ItemsPanel`、滚动模板和父容器是否给列表有限的视口高度。
3. 对数据绑定的 `ListBox` / `ListView`，用同一份数据单独对照虚拟化设置。典型配置是 `VirtualizingStackPanel`、`IsVirtualizing=True` 和 `ScrollViewer.CanContentScroll=True`。需要按像素滚动时用 `VirtualizingPanel.ScrollUnit=Pixel`。有效时，已创建的行数会接近可见行加缓存行。若耗时集中在查询或重复绑定，分别检查数据路径，以及程序选中分类后是否又显式调用了选择事件已触发的刷新。[WPF 控件性能指南](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-performance-controls)
4. 使用 `VirtualizationMode=Recycling` 时，滚到底再跳回开头，核对行内容、选中项、读屏名称和快捷键实际命中的条目。依赖结果顺序的快捷键编号应从当前结果映射取得。`AlternationIndex` 用于交替样式，容器回收后不能作为条目的绝对序号。

## 双击 exe 之后忙碌光标长时间旋转

普通重复启动时，将请求交给已有实例并退出。只有显式安排重启、需要接管正在退出的旧实例时，才按项目的交接时限等待。用于显示窗口的 `--show` 也可能来自普通快捷方式，应独立于接管信号。

应用已有单实例服务时沿用该入口。新接 WPF 具名互斥锁时，在 UI 线程启动期间调用下例一次，使所有权保持到正常退出和清理完成。名称沿用应用已有的标识和作用域，`Local\` 表示每个 Windows 登录会话各一份。正常启动及烟测分流见[启动示例](dev-switches.md)。

```csharp
private Mutex? _instanceMutex;
private bool _ownsInstance;

private bool TryOwnInstance(TimeSpan wait)
{
    _instanceMutex = new Mutex(false, @"Local\Xxx.App");
    try { _ownsInstance = _instanceMutex.WaitOne(wait); }
    catch (AbandonedMutexException) { _ownsInstance = true; }
    return _ownsInstance;
}

protected override void OnExit(ExitEventArgs e)
{
    try { base.OnExit(e); }
    finally
    {
        if (_ownsInstance) _instanceMutex!.ReleaseMutex();
        _instanceMutex?.Dispose();
    }
}
```

`WaitOne` 报告互斥锁被遗弃时，调用线程已经取得所有权。如果应用有中断写入的恢复流程，在继续使用相应数据前执行它。正常退出时由获得锁的线程释放。[.NET Mutex](https://learn.microsoft.com/en-us/dotnet/api/system.threading.mutex)

普通重复启动若早于首个实例的接收端就绪，沿用有时限的转发或重试，以接收结果判定是否送达。显式重启接管超时时报告交接失败。改动这两条路径时，分别核对重复打开只执行一次请求、旧实例退出后只有一个新实例进入初始化。

## 冷启动慢，耗时却不在磁盘

先按 [分段计时](dev-switches.md#分段计时探针定位启动耗时) 区分配置读取、第三方库首次初始化、索引构建、窗口构造和呈现。词典等库可能在第一次函数调用时加载大量内置数据，不能仅凭函数名将它算成磁盘或业务计算开销。

若测量支持后台初始化，保留三个契约：

- UI 与低级键鼠钩子回调不阻塞等待。低级钩子超时可能被系统静默移除，重活移到工作线程。[Windows 低级键盘钩子](https://learn.microsoft.com/windows/win32/winmsg/lowlevelkeyboardproc)
- 未完成的索引不返回“未找到”。使用异步就绪状态，或由可等待的后台调用方等待完整结果；UI 可显示加载态并在完成后重查。
- 后台异常传回既有错误提示与恢复流程，不能只吞异常并返回空库。

优化后重测用户实际感知的入口，例如热键呼出、重复启动和首次开窗。是否继续优化由收益决定，不把某台机器的耗时当成框架下限。

## 点了「设置」，窗口偶尔没到最前面

用 `GetForegroundWindow()` 和重复 A/B 试验区分托盘菜单关闭时的前台移交、系统拒绝激活与应用回归。先验证 `Show` / `Activate` / `Focus` 的实际路径；重试应有上限，并在用户切换应用或窗口关闭后停止。

若已有实现用短暂切换 topmost 提高 z 序，保留以下边界。它只能改变层叠位置，不能证明获得键盘焦点，也不应在缺少复现时默认添加：

```csharp
// 只在「彻底抢输」这条分支跑，正常抢到前台时完全不执行
static void RaiseAboveBlocker(Window w, IntPtr hwnd, IntPtr blocker)
{
    if (hwnd == IntPtr.Zero || w.Topmost) return;          // ① 置顶窗口一律跳过
    var fg = GetForegroundWindow();
    if (fg == hwnd || fg != blocker) return;               // ② 只压过一开始那个对手
    const uint f = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
    SetWindowPos(hwnd, HWND_TOPMOST,   0, 0, 0, 0, f);
    SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, f);
}
// ③ 调用点：gaveUp 要单独判，不能跟着整个退出分支走
if (gaveUp && stable == 0) RaiseAboveBlocker(w, live, blocker);
```

示例中的 `blocker` 是开始激活时的前台窗口，`stable` 是连续确认次数，`gaveUp` 表示真正超时。不要改变本来置顶的窗口，不盖住用户后来切入的第三个应用，也不把窗口关闭等退出原因当成超时。按 [间歇性问题验证](dev-switches.md#间歇性问题跑-n-轮记比分) 复测；无法稳定复现时保留不确定性。

## 应用突然消失，没留下任何日志

WPF 默认在 UI 线程抛出未捕获异常时直接退进程，用户只看到窗口凭空消失。三个入口都要挂：

```csharp
DispatcherUnhandledException                // UI 线程
AppDomain.CurrentDomain.UnhandledException  // 其他线程
TaskScheduler.UnobservedTaskException       // 没有 await 的 Task
```

仅对可恢复的 UI 异常设置 `e.Handled = true` 并提示；无法保证状态一致时不要强行继续运行。`AppDomain` 那个进来时进程已经在终止；`TaskScheduler` 那个默认不杀进程（.NET 4.5 起未观察的任务异常不再升级，.NET Core / 5+ 沿用这个默认），但异常已经发生、还要等 GC 回收任务时才浮出来——两个都只能把堆栈写进日志。日志可简单追加时间戳与异常，写到产品约定的可写数据目录；不要因便携形态就假定 exe 同级可写，也不为日志放宽受保护程序目录权限。

三个入口都挂了、日志还是空的，就要考虑第四种消失：**它不是异常，是某处代码正常地调了 `Shutdown()`**——异常处理器一个都不会响。临时给关闭事件挂个栈探针，让肇事者自报家门：

```csharp
Dispatcher.ShutdownStarted += (s, e) =>
    File.AppendAllText(log, "ShutdownStarted:\r\n" + Environment.StackTrace + "\r\n");
```

初始化赋值触发 `SelectionChanged` 等业务事件时，可能沿正常逻辑排队调用 `Shutdown()`。同时检查关闭调用点与 Dispatcher 操作；关闭开始后 `Window.Show()` 可能不抛异常却产生零尺寸窗口，smoke 需验证布局结果。

## 非模态窗口上的 IsCancel="True" 静默失效

症状：在二级窗口（设置、操作历史、关于、预设等）里写了 `<Button Content="取消" IsCancel="True" />`，点击「取消」按钮窗口毫无反应，按键盘 <kbd>Esc</kbd> 窗口也不关闭。

根因：WPF 的 `Button.IsCancel = true` 仅在**模态对话框（`ShowDialog()`）** 中会自动设置 `DialogResult = false` 并关闭窗口。在托盘小工具广泛使用的**非模态窗口（`Show()`）** 中，设置 `DialogResult` 会直接抛出 `InvalidOperationException`；WPF 在非模态下仅负责把 <kbd>Esc</kbd> 键转发给该按钮的 `Click` 事件。若按钮**没有显式绑定 `Click` 事件或 `Command`**，点击和 <kbd>Esc</kbd> 都会**静默失效（完全没有任何操作发生）**。

改法：非模态窗口的取消/关闭按钮不能偷懒，必须显式挂载 `Click="OnCancel"`（后台调用 `Close()`）或绑定 Command：

```xml
<!-- 错误：非模态窗口下静默失效，关不掉窗口 -->
<Button Content="取消" IsCancel="True" />

<!-- 正确：显式绑定 Click 或 Command -->
<Button Content="取消" IsCancel="True" Click="OnCancel" />
```

```csharp
private void OnCancel(object sender, RoutedEventArgs e)
{
    // 若绑定的 ViewModel 支持未保存改动回滚，取消时需重新从磁盘加载配置
    if (DataContext is SettingsViewModel vm)
    {
        vm.CancelCommand.Execute(null); // 内部执行 _settingsService.Load() 回滚内存改动
    }
    Close();
}
```

## DI 容器里的窗口注册成单例，关闭后第二次打开必崩

症状：开机后首次打开「设置」或「历史」窗口一切正常，点击右上角 `X` 或「取消」关闭窗口后，再次从托盘菜单或快捷键打开该窗口时，程序直接抛出未捕获异常崩溃：
`InvalidOperationException: Cannot call Show on a window after it has closed.`

窗口关闭后，再次从 DI 容器解析 `AddSingleton<SettingsWindow>()` 仍会得到已关闭的实例。需要保留该实例时，拦截普通关闭操作并隐藏窗口，明确退出应用时再关闭。需要每次重新加载设置时，通过工厂或 transient 注册创建窗口。[WPF 窗口的关闭与隐藏](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/windows/how-to-close-window-dialog-box)

同类窗口只允许打开一份时，托盘和快捷键共用一个入口。以下示例使用已有的 DI 容器：

```csharp
private void OpenWindow<TWindow>() where TWindow : Window
{
    if (_host is null) return;

    // 1. 若当前已有活着并显示的实例，直接激活置顶，避免重复开窗
    var existing = Application.Current.Windows.OfType<TWindow>().FirstOrDefault();
    if (existing is not null)
    {
        if (!existing.IsVisible) existing.Show();
        WindowEffects.BringToFront(existing);
        return;
    }

    // 2. 没有活着的实例，通过 DI 解析新的 Transient 实例并打开
    var window = _host.Services.GetRequiredService<TWindow>();
    window.Show();
}
```

主窗口和工具窗口都按实际关闭/隐藏策略选择生命周期，验证首次打开、关闭后重开及应用退出。
