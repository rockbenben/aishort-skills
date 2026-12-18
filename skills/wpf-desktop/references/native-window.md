# Windows 窗口自动采集

在 Windows 10 1703+ 或 Windows 11 的交互桌面使用 Windows PowerShell 5.1、Node.js 和目标程序的同级权限。用目标进程号和控件的 UI Automation AutomationId 选择窗口，多个窗口时加 `-Hwnd` 指定十进制句柄。可用 Accessibility Insights 查看 ID。采集器只读，不启动或操作应用。

```powershell
powershell.exe -NoProfile -Sta -File "{SKILL_DIR}/scripts/collect-window.ps1" -ProcessId 4321 -ActionId Save
```

默认直接运行随包检查，采集或检查失败返回非零。加 `-Json` 仅输出 UTF-8 环境下可保存的记录，另交给 `scripts/check-observations.mjs`。重复 ID、跨进程、隐藏、最小化或读取期间窗口移动都会失败。使用当前显示器工作区和物理像素。需要 DWM 和支持 UIA 的目标控件。

- 默认采集 probe，实读进程、可见控件和 DWM 边框。加 `-TitleId Heading` 采集 layout。在等待期间用键盘移到主操作上，采集器要求该控件实际获得焦点。只观测焦点，不推断输入来源或完整 Tab 顺序。
- 加 `-Half Left` 或 `-Half Right` 核对标准左右对半贴靠，其他分区需提供真实目标区域。
- 加 `-Anchor BottomRight` 等待一次同尺寸移动及后续内容改变尺寸，按初始位置的指定角计算期望矩形。支持 TopLeft、TopRight、BottomLeft、BottomRight。在同一显示器上由测试驱动执行移动和内容变更。焦点和锚点各自默认等 10 秒，可用 `-Seconds` 调整。稳定判定使用间隔 250 毫秒的两次采样。
