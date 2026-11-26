---
name: desktop-app-style
description: >-
  Design, implement, or review Electron, Tauri, and WPF desktop UI.
  涵盖窗口样式、视觉与可访问性、响应式布局、桌面控件和交互验收。
metadata:
  version: "0.1.27"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/desktop-app-style
    files:
      - references/appearance.md
      - references/shell.md
      - references/content.md
      - references/feedback.md
---

# 桌面应用样式

从用户最常操作的窗口入手，确认目标系统、窗口类型、现有主题和控件库，以及用户要完成的任务。局部改造沿用项目现有样式资源和平台控件。评审时用可复现的操作描述问题，例如“缩窄设置窗口后，保存按钮被遮住”，并指出需要调整的容器或控件。

有公开 GitHub 仓库的应用必须在界面中至少提供一处带 GitHub 图标的可点击入口，直接打开该项目的公开仓库主页。入口可放在「关于」、帮助菜单或设置页，纯图标入口须有可访问名称。验收时确认入口可找到，并检查点击后打开的是该项目的公开仓库。

没有独立支持站点时，GitHub 仓库可以是唯一的支持入口。把带 GitHub 图标的链接放在用户找帮助的位置，并用「在 GitHub 获取帮助」等标签说明用途。项目通过 GitHub Issues 接收反馈时，可另设「反馈问题」直达 Issues。

## 按任务查阅

| 任务 | 指南 |
| --- | --- |
| 系统主题、滚动条、对比度、排版、图标、卡片与面板 | [主题、排版与视觉样式](references/appearance.md) |
| 标题栏、分栏与窗口缩放、导航、菜单、托盘、命令面板、工具栏与状态栏 | [窗口布局与导航](references/shell.md) |
| 表单、选择控件、列表与表格、搜索、拖拽 | [表单、数据与内容操作](references/content.md) |
| 加载、空状态、操作反馈、弹窗、提示与帮助、动效 | [反馈、浮层与动效](references/feedback.md) |

先读主要任务对应的参考，再沿链接查阅受影响的行为。例如把搜索框移进标题栏时，从窗口布局查拖动区和系统按钮避让，再查搜索控件的交互。

## 按宿主查实现

- **Electron 和 Tauri 的 Web 渲染层。** 修改或评审 HTML、CSS、DOM 时，按当前任务在已安装的 `modern-web-guidance` 中用 `search` 和 `retrieve` 查对应指南，例如表单、弹窗、滚动条或响应式布局。根据项目最低支持的 Chromium 或 WebView 核对能力和回退，再在应用中验收。技能不可用时，查现有控件库或目标宿主的文档。
- **桌面窗口与应用外壳。** 标题栏、窗口拖动、分栏和应用菜单在[窗口布局与导航](references/shell.md)验收，并从对应章节查找宿主实现。
- **WPF 原生界面。** 实现沿用现有的 XAML 资源、控件模板、命令和自动化语义，框架细节查 `wpf-desktop`。从本技能的任务表选参考，在实际窗口中验收。

## 在实际窗口验收

- 选择相关参考里的验收场景，在目标桌面宿主完成一次实际任务。窗口缩放、长译文、较大字号和系统外观切换按改动范围组合验证。只读评审用已有证据判断，记录尚待实机验证的行为。
- 紧凑控件分别检查图形大小和可点击范围，给相邻控件留出各自的点击区域。支持触屏的应用按实际输入设备试用。[点击目标尺寸](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- 检查键盘操作时焦点可见，尤其是固定栏和浮层附近。截图用于核对对齐、间距与颜色，交付时说明实际验证过的窗口、宿主和操作，以及待验证的行为。[焦点遮挡](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)
