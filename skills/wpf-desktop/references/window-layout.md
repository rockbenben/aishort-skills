# 窗口布局、DPI 与主题

## 副屏上窗口位置算错

`app.manifest` 里必须声明 PerMonitorV2：

`dotnet new wpf` **不会生成这个文件**，要自己建 `app.manifest` 并在 csproj 里用 `<ApplicationManifest>` 指过去（见 `project-setup.md` 的 csproj 片段）。层级贴错一层不报错、清单被静默忽略，正好就是这一节要防的 bug，所以给完整文件：

```xml
<?xml version="1.0" encoding="utf-8"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity type="win32" name="Xxx.App" version="1.0.0.0" processorArchitecture="*"/>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/>
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">permonitorv2,permonitor</dpiAwareness>
    </windowsSettings>
  </application>
</assembly>
```

清单需符合 schema：先放 `assemblyIdentity`，声明目标 Windows 的 compatibility，再设置 `windowsSettings`。不要把物理像素直接当成 DIP；按窗口所在屏幕的 DPI 换算，移动到不同缩放的屏幕后复验。

两个配套的坑。一是同时开了 `UseWindowsForms` 的混合工程（用 WinForms 托盘图标或剪贴板时会这样），WinForms 的分析器会对清单里这两行报 `WFO0003` 让你改用 `ApplicationHighDpiMode`。那条建议只对真正的 WinForms 应用成立，它作用于 WinForms 生成的 `Main` 里那句 `Application.SetHighDpiMode`，而 WPF 应用的 `Main` 不经过那里。清单才是 WPF 的正规途径，直接 `<NoWarn>$(NoWarn);WFO0003</NoWarn>` 并在旁边写清理由。

二是验证别用 `GetAwarenessFromDpiAwarenessContext`，`DPI_AWARENESS` 这个枚举压根没有 V2 这一档，最大值就是 2（per-monitor），V2 上下文查出来也是 2，看着像没配成功。要用 `AreDpiAwarenessContextsEqual` 拿进程的上下文去和 `DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2`（值 -4）比。

## 对话框在小屏上，确定按钮跑到任务栏底下

用 `SizeToContent="Height"` 的编辑器窗口高度完全由内容决定，必须封顶，否则内容一多就长到屏幕外——首当其冲的是「确定 / 取消」那一行。

按目标显示器的工作区和缩放计算上限，避免固定高度在小屏溢出、在大屏过早滚动。

改成运行时按窗口所在那块屏的工作区算：

```csharp
w.SourceInitialized += (_, _) => {
    var hwnd = new WindowInteropHelper(w).Handle;               // 到这一步才非零
    var mi = new MONITORINFO { cbSize = Marshal.SizeOf<MONITORINFO>() };
    // 拿不到显示器信息就什么都不做——退回 XAML 里那个保守的 MaxHeight
    if (!GetMonitorInfo(MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST), ref mi)) return;
    var scale = VisualTreeHelper.GetDpi(w).DpiScaleY;          // 这块屏自己的缩放
    var cap = (mi.rcWork.Bottom - mi.rcWork.Top) / scale - 72;  // 留点上下呼吸
    w.MaxHeight = Math.Max(cap, w.MinHeight);                   // 不能低于自己声明的下限
    if (!double.IsNaN(w.Height) && w.Height > cap) w.Height = cap;
};
```

三个点容易写错。一是别用 `SystemParameters.WorkArea`，它给的是**主屏**的工作区，而声明了 PerMonitorV2 之后不存在「整个桌面一个尺寸」，对话框又通常是 `CenterOwner`，主窗口在副屏时就错了。二是 DPI 换算直接用 `VisualTreeHelper.GetDpi(窗口)`，PerMonitorV2 下它返回的就是该窗口那块屏的缩放，不必自己去 P/Invoke `GetDpiForMonitor`。三是 `GetMonitorInfo` 的返回值必须判：不判的话探测失败时 `mi.rcWork` 全是零，`cap` 算成负数，`Math.Max(cap, w.MinHeight)` 会把窗口按到 `MinHeight` 上——那可不是「退回 XAML 里那个保守值」，而是把对话框压成一条。

XAML 保留按最小支持工作区选定的兜底值，供探测失败时使用；工作区 DIP 样例及运行时按钮边界验收统一见[布局检查](dev-switches.md#截图的盲区)，不要沿用已知会溢出的旧上限。

### 窗口封顶了，正文和按钮仍可能在屏外

`FitToWorkArea` 限制窗口，不一定约束 `SizeToContent="Height"` + `AllowsTransparency="True"` 下的正文测量。长正文仍可能把按钮挤出工作区；整窗离屏截图也可能包含屏外按钮。需要同时限制可滚动正文并验证按钮屏幕坐标。

修法是给**正文内容**再封一次，取窗口所在那块屏的工作区（不是主屏），并留出标题/按钮/边距：

```csharp
w.SourceInitialized += (_, _) => {
    var workHeight = WorkAreaHeightInDips(w);   // 与上面的 FitToWorkArea 共用同一份；失败返回 0
    if (workHeight > 0)
        msgScroll.MaxHeight = Math.Clamp(workHeight * 0.35, 120, 320); // 比例/上下限按字体和按钮行实测
};
```

保留窗口 `MaxHeight`，另用超长正文覆盖此分支，按[布局验收](dev-switches.md#截图的盲区)检查实际按钮位置。

## 双形态窗口在多屏切换时坐标跳跃与越界

症状：在双屏或多屏混合 DPI 环境下，迷你小窗展开成大工作台时，窗口偶尔会跳到另一台屏幕上；或者展开后窗口标题栏超出了屏幕上边界无法拖动。

根因：
1. 不同形态共用同一组坐标缓存，展开大窗时直接套用迷你窗的左上角坐标，导致大窗口右侧或底部溢出屏幕。
2. 使用 `SystemParameters.WorkArea` 误取主屏工作区，副屏上的窗口展开时被主屏工作区范围强行纠正，产生跨屏飞跃。
3. 展开时未基于 `MonitorFromWindow` 重新计算并执行安全边界钳制。

改法：
1. 按形态分别缓存坐标（如 `_compactPosition` 与 `_workbenchBounds`）。
2. 尺寸切换前通过 Win32 `MonitorFromWindow` 获取窗口当前所在的实际屏幕工作区。
3. 扩展尺寸后必须执行 `ClampToWorkArea(window)` 钳制，确保窗口右上角、标题栏永远在屏幕可视安全区内。

## 系统贴靠与窗口尺寸

- **最大化后留缝或贴靠后填不满。** 检查给可调整窗口设置的 `MaxWidth` / `MaxHeight` 和自定义 `WM_GETMINMAXINFO`。如果上限只用于首开或恢复时给工作区留边距，等依赖该上限的布局及位置恢复结束后，撤掉临时上限，让系统接管后续最大化和贴靠。按内容定高的对话框仍应保留工作区与滚动正文的上限，工作区探测失败时保留 XAML 兜底。复验时把 DWM 可见窗口边界与目标屏幕的工作区或贴靠分区统一成物理像素后比较。[WM_GETMINMAXINFO](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-getminmaxinfo)
- **分区比窗口最小尺寸窄。** 用窄窗重排后仍能完成主要任务的范围校准 `MinWidth` / `MinHeight`，并在目标屏幕缩放下检查能否进入预期分区。[布局检查](dev-switches.md#截图的盲区)
- **自绘最大化按钮悬停时没有贴靠布局。** 确认系统开启悬停入口后，优先检查能否沿用系统标题栏按钮。保留自绘时，检查最大化和还原按钮区域的 `WM_NCHITTEST` 是否返回 `HTMAXBUTTON`，并复验按钮外的标题栏拖动、按钮的单次点击和键盘操作。普通 WPF 控件的鼠标命中设置只覆盖客户区交互。[Windows 11 贴靠布局](https://learn.microsoft.com/zh-cn/windows/apps/desktop/modernize/ui/apply-snap-layout-menu)

## WindowChrome 自定义标题栏上的按钮点不动（命中测试被吃掉）

症状：为消除 Windows 原生厚重且割裂的默认标题栏（首栏），在窗口上应用了 `WindowChrome`（如 `CaptionHeight="40"`）实现无边框沉浸式顶栏。但嵌入在顶栏中的自定义控件（关闭按钮 `✕`、置顶图钉 `📌`、操作图标按钮、拖拽手柄）点击完全没有反应，鼠标移动上去甚至没有 Hover 状态变化。

根因：`WindowChrome` 默认将 `CaptionHeight` 范围内的整个矩形区域转译为 Win32 原生 `HTCAPTION`（窗口拖拽非客户区）。操作系统捕获了 `HTCAPTION` 消息并接管了拖拽手势，导致 WPF 内部的路由事件系统（`MouseDown`、`MouseEnter`、`Click`）完全被旁路吃掉。

改法：所有需要响应鼠标点击、悬浮或拖拽手势的子元素，必须显式附加 `WindowChrome.IsHitTestVisibleInChrome="True"`。父级 Grid / Border 容器保持不设该属性，控件之间的空白区域仍可原生保留拖拽窗口与双击最大化：

```xml
<WindowChrome.WindowChrome>
    <WindowChrome CaptionHeight="40" ResizeBorderThickness="6" CornerRadius="0" GlassFrameThickness="0" UseAeroCaptionButtons="False" />
</WindowChrome.WindowChrome>

<!-- 顶栏中的交互按钮必须显式声明命中测试穿透 -->
<Button WindowChrome.IsHitTestVisibleInChrome="True" Click="OnCloseClick" ... />
```

## 深色应用配了个白色标题栏

看着像窗口只重绘了一半。`DWMWA_USE_IMMERSIVE_DARK_MODE` 的值是 20（[官方枚举](https://learn.microsoft.com/windows/win32/api/dwmapi/ne-dwmapi-dwmwindowattribute)，标注 Win11 build 22000 起支持），要在 `SourceInitialized` 里调用，那时候 HWND 才存在：

```csharp
// hwnd 从 new WindowInteropHelper(w).Handle 取，SourceInitialized 之后才非零
int dark = isDarkTheme ? 1 : 0;
DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ref dark, sizeof(int));
```

要覆盖 Win10 的话还有一档历史包袱：这个属性在 Win10 build 18985 之前的编号是 **19**，用 20 调过去会被静默忽略（`DwmSetWindowAttribute` 对不认识的编号返回错误码，不抛异常）。稳妥写法是先试 20、失败再试 19，两次都不判返回值就会得到「Win11 好好的、Win10 上标题栏还是白的」。

### 跟随系统主题只在重启后生效

托盘常驻的应用也要接收系统外观变更。可使用 `SystemEvents.UserPreferenceChanged`，在应用退出时取消订阅。将回调调度到 UI Dispatcher，在那里重新读取当前的主题选项。仅在选择「跟随系统」时重新读取 Windows 应用配色，实际配色变化时才替换主题资源，并同步所有已打开窗口的原生标题栏。验收时保持窗口打开，分别检查「跟随系统」能随 Windows 切换以及手动选定的主题保持生效。

## 德语界面上控件被挤没

同一个界面，中文标签短，德语和俄语能长出一倍，容器选错就会有控件被挤没。

| 容器                    | 给子元素的可用宽度 | 宽度不够时                         |
| ----------------------- | ------------------ | ---------------------------------- |
| StackPanel（水平）      | 无限               | 子元素永不换行，超出部分被上层裁掉 |
| DockPanel               | 按声明顺序递减     | 最后停靠的元素可能一点宽度都拿不到 |
| Grid 的 `*` 列          | 按剩余空间分配     | 正常收缩，配合 TextTrimming 截断   |
| Grid 同一格放多个子元素 | 各自拿满整格       | 并列元素互相重叠                   |
| WrapPanel               | 放不下就换行       | 按钮组不会互相挤没                 |

水平 StackPanel 传给子元素的可用尺寸是 `double.PositiveInfinity`，子元素被告知想多宽都行，`TextBlock` 于是永远不会换行。所以控件模板里如果用水平 StackPanel 包住 `ContentPresenter`，这个控件的文字标签在全应用范围内都不可能换行，外面套多少层 Grid 都没用。DockPanel 则按声明顺序分配，三个 `Dock="Left"` 的按钮加一个 `Dock="Right"` 的关闭按钮，标签一长关闭按钮就只剩几个像素。

规则是：一行里只要有必须可点的东西，就用 Grid 的 `Auto` 列先把它的宽度锁住，剩下的交给 `*` 列去截断或者交给 WrapPanel 去换行。

例如，文件路径末尾的“浏览…”按钮在德语下可能被裁掉。若上下文足以说明“…”会打开选择器，可为按钮设置 `Content="…"`，并把本地化的操作名称同时绑定到 `ToolTip` 和 `AutomationProperties.Name`。

写这个样式时有一个静默陷阱：**具名 Style 不会自动继承隐式样式**。

```xml
<Style x:Key="PickerButton" TargetType="Button" BasedOn="{StaticResource {x:Type Button}}">
```

漏掉 `BasedOn` 那一句，按钮会掉光配色和模板，变成系统默认的灰按钮——而且它不报错，只是长得不对。

若换行文字紧贴滚动条，在 `ScrollViewer` 上设置 `Padding`。默认模板将其传给内容承载器的 `Margin`，滚动条位于单独的网格列。自定义模板需确认这条绑定仍然生效。

**这条规则可以机械化，别只当成 review 要点。** 判据是纯结构的，扫 XAML 就能查：

> `TextWrapping="Wrap"` 的 `TextBlock`，若父容器是水平 `StackPanel`
> （给子元素的可用宽度是无限），而它自己**既没有 `Width` 也没有 `MaxWidth`**
> —— 那么换行永远不会发生，写的那个 `Wrap` 是一句空话。
>
> `WrapPanel` 不在这条规则里：它给子元素的是可用宽度，放不下才换行（见上表）。只有
> `WrapPanel` 自己被放进无限宽的测量里时才会把无限传下去，那种情况要沿祖先链看。

源码检查需排除已设置 `Width` / `MaxWidth` 的控件，并考虑绑定和祖先约束，避免把合法换行判成缺陷。优先用 `Grid` 的 `*` 列提供有限宽度；确需无限宽父容器时再为文本设置上限。长译文与条件性 UI 的验证见 `dev-switches.md`。

还有一个反直觉的组合要避开。给带 `TextTrimming` 的 `TextBlock` 加 `MinWidth`，会让它的测量宽度超过所在单元格，负责截断的主体就从 TextBlock 变成父容器的裁剪。TextBlock 自己截断是从文本末尾切并补省略号，父容器裁剪只按流向切掉超出部分。左到右布局下切的是尾巴看不出问题，阿拉伯语这种右到左布局下切掉的是字符串开头，而且没有省略号。

## 切了语言，日期还是英文格式

先确认日期和数字应跟随界面语言还是系统区域。绑定未指定 `ConverterCulture` 时，WPF 按目标元素的 `Language` 转换，默认是 `en-US`。在窗口或页面根元素设置 `Language = XmlLanguage.GetLanguage(formatCulture.IetfLanguageTag)`，其中 `formatCulture` 取产品选定的区域。切换语言时按这项约定更新已打开与新开的窗口。用界面语言和系统区域不同的组合检查一项真实日期或数字。[WPF 绑定的转换区域](https://learn.microsoft.com/dotnet/api/system.windows.data.binding.converterculture)

布局方向按界面语言在各窗口根设置 `FlowDirection`。子元素通常继承方向并随容器镜像，直接扫描 `Left` 或单边 `Margin` 无法断定错位。将 LTR 和 RTL 下的控件边界变换到同一外层坐标系，分别核对图文顺序、边距、方向图标的含义及点击位置，仅对实际表现错误的局部补偿。独立弹出窗口需要单独观察。[WPF 双向布局](https://learn.microsoft.com/dotnet/desktop/wpf/advanced/bidirectional-features-in-wpf-overview)
