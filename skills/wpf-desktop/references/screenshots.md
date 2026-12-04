# WPF 批量截图

一次需要截取多个场景时，先按[默认界面范围](../SKILL.md#验证与交付)列出要拍的独立界面和测试条件。常规检查用同一主语言，各独立界面按需留一张图。专项检查逐个选择相关组合。例如英文长文案在窄窗被截断时，检查该界面的英文窄窗场景，按需补一张正常宽度的对照图。

已有 `--shots <目录>` 时，先核对它将生成的窗口和状态。输出范围超出任务需要时，缩小参数或改用定向截图。任务要求实现该开关时，在 `OnStartup` 的单实例互斥体检查前添加独立分支，设置 `ShutdownMode.OnExplicitShutdown`，通过 Dispatcher 在布局就绪后运行截图流程，完成后退出。`--smoke` 只构造并布局窗口。

用 `RenderTargetBitmap` 离屏渲染指定窗口，再由 `PngBitmapEncoder` 写出 PNG。模拟工作区高度时，按[工作区 DIP 算法](dev-switches.md#布局与交互验证)准备所需高度。每个窗口应用指定主题，并通过正常开窗入口应用当前语言和方向。[窗口区域与双向布局](window-layout.md#切了语言日期还是英文格式)

```csharp
void Shot(Func<Window> make, double workAreaHeight, Stream output, Action<Window>? tweak = null)
{
    var window = make();
    window.WindowStartupLocation = WindowStartupLocation.Manual;
    window.Left = -32000;
    window.Top = -32000;
    window.ShowActivated = false;
    try
    {
        window.Show();
        // Show 可能按真实显示器重设高度上限。应用模拟值后重新布局再读取实际尺寸。
        window.MaxHeight = workAreaHeight;
        tweak?.Invoke(window);
        window.Dispatcher.Invoke(() => { }, DispatcherPriority.Loaded);
        window.UpdateLayout();
        var bitmap = new RenderTargetBitmap((int)Math.Ceiling(window.ActualWidth),
                                            (int)Math.Ceiling(window.ActualHeight),
                                            96, 96, PixelFormats.Pbgra32);
        bitmap.Render(window);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        encoder.Save(output);
    }
    finally
    {
        window.Close();
    }
}
```

输出文件名标明窗口和测试条件。布局依赖列表内容时，用同一组已知记录做渲染和布局测量。离屏图像可包含工作区外的控件，模拟的 `MaxHeight` 也可能掩盖运行时封顶问题。控件可达性走[实际窗口的布局验证](dev-switches.md#布局与交互验证)。
