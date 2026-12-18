# Windows 窗口自动采集

在 Windows 10 1703+ 或 Windows 11 的交互桌面使用 Windows PowerShell 5.1、Node.js 和目标程序的同级权限。用目标进程号和控件的 UI Automation AutomationId 选择窗口，多个窗口时加 `-Hwnd` 指定十进制句柄。可用 Accessibility Insights 查看 ID。采集器只读，不启动或操作应用。

```powershell
powershell.exe -NoProfile -Sta -File "{SKILL_DIR}/collect-window.ps1" -ProcessId 4321 -ActionId Save -TitleId Heading
```

默认直接运行随包检查，采集或检查失败返回非零。加 `-Json` 仅输出 UTF-8 环境下可保存的记录，另交给 `check-controls.mjs`。重复 ID、跨进程、隐藏、最小化或读取期间窗口移动都会失败。使用当前显示器工作区和物理像素。需要 DWM 和支持 UIA 的目标控件。
采集 window 的工作区、标题和主操作边界。原生 UIA 的矩形不证明控件无遮挡，也不覆盖滚动及焦点返回。浏览器内的交互见[页面采集](dom.md)。
