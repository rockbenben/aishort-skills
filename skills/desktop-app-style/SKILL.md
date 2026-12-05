---
name: desktop-app-style
description: >-
  Design, implement or review desktop UI for Electron, Tauri and WPF.
  适用于窗口布局、主题与控件、键盘交互、截图评审和实机界面验收。
metadata:
  version: "0.1.46"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/desktop-app-style
    files:
      - references/appearance.md
      - references/shell.md
      - references/commands.md
      - references/forms.md
      - references/content.md
      - references/feedback.md
---

# 桌面应用样式

从用户指定的窗口和操作开始，确认目标系统、现有控件库和要达成的结果。设计任务给出布局、状态与交互方案。实施时沿用现有主题和平台控件，评审时按现有证据给出发现。

## 按任务查阅

| 改动或症状 | 指南 |
| --- | --- |
| 主题切换、滚动条、对比度、排版、图标与面板 | [主题与视觉样式](references/appearance.md) |
| 标题栏拖动、系统按钮、分栏、窗口缩放与导航定位 | [窗口布局与导航](references/shell.md) |
| 右键菜单、托盘、快捷键、命令面板、工具栏与状态栏 | [菜单、命令与工具栏](references/commands.md) |
| 输入、校验、设置页、模式切换与旧数据回填 | [表单与设置](references/forms.md) |
| 列表选择与批量操作、搜索命中、拖拽与重排 | [列表、搜索与拖拽](references/content.md) |
| 加载与空状态、操作结果、重试、确认框、提示与动效 | [反馈与浮层](references/feedback.md) |

按实际改动选择指南及该页末尾的验收用例。例如把搜索框移入标题栏，要验证窗口仍可拖动，也要验证输入、选词和选择结果仍可用。对有公开 GitHub 仓库的应用，界面中至少有一处带 GitHub 图标、可访问名称的可点击入口，直接打开已确认的项目仓库主页。它可以是唯一的支持入口。

## 按宿主实施

- **Electron／Tauri。** HTML、CSS 和 DOM 行为按目标 Chromium 或系统 WebView 的最低支持版本选择实现与回退。修改或评审 Web 控件时，用已安装的 `modern-web-guidance` 的 `search` 和 `retrieve` 查对应主题。单独使用本技能时，可直接查宿主与现有控件库的文档。窗口命令、拖动区域和系统按钮须在具体桌面壳复验。
- **WPF。** 复用 XAML 资源、控件模板、命令和自动化语义。窗口非客户区的命中测试、DPI 换算和系统贴靠可查 `wpf-desktop` 的窗口布局指南。

## 验收与交付

设置页涉及登录自启或更新时，系统行为照搬宿主技能的通用设置及例外。样式评审覆盖用户能操作的控件、焦点及成功、取消、失败后的反馈，复用已有的系统回读和产物验收证据。仅调整布局或文字时，复测该窗口即可。

**默认界面检查。** 用项目主语言从主界面查起，主题、窗口尺寸和缩放各用一个常用设置。任务指定或受影响的界面、语言优先。主界面及设置页、托盘菜单等独立界面，可按需各截一张代表图。常规全面检查的截图通常控制在十几张以内。涉及多语言、主题、窗口尺寸或 DPI 时，只补与任务相关的场景。

评审已有截图时，指出可见的窗口和控件状态，例如底部按钮已被裁切。滚动可达性、保存行为和键盘焦点需要操作证据。只读评审可结合源代码及已有录屏或测试记录说明证据来源。

能运行时，在实际宿主从正常入口完成受影响的操作。按布局问题选择窄窗、长译文或较大字号。改动自绘或改色控件时，检查受影响的主题与状态。分别检查紧凑图标的命中区域，以及键盘焦点在固定栏或浮层附近的可见性。报告宿主、窗口、操作、观察到的结果与待实机确认项。[点击目标尺寸](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [焦点遮挡](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)
