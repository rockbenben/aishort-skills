---
name: desktop-app-style
description: >-
  Design or review Electron, Tauri and WPF desktop UI. 桌面应用样式设计与改造，适用于一体化标题栏、主题滚动条、对比度、工具栏布局和键盘交互。
metadata:
  version: "0.1.2"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/desktop-app-style
---

# 桌面应用样式

从用户最常操作的窗口入手，确认目标系统、窗口类型、现有主题入口，以及用户在这个窗口要完成的动作。局部改造沿用现有控件库和视觉语言。评审时用具体操作描述问题，例如“缩窄设置窗口后，保存按钮被滚动条遮住”，并指出应调整的容器或控件。

## 标题栏与窗口行为

新建或重做主窗口时，优先把窗口标题、当前文档或常用工具放进同一条应用顶栏，省去重复的系统标题行。给平台窗口按钮和一段连续的拖动空白各自留出空间。简单对话框可沿用与主题协调的系统标题栏。

| 框架 | 怎样实现一体化标题栏 |
| --- | --- |
| Electron | 在 `BrowserWindow` 使用 `titleBarStyle: 'hidden'`。macOS 保留左上角系统按钮，Windows/Linux 可用 `titleBarOverlay` 保留窗口控件。按实际控件区域为内容留位。空白区使用 `app-region: drag`，其中的按钮、输入框和可选择文本使用 `app-region: no-drag`。[Electron 自定义标题栏](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar) |
| Tauri 2 | 按目标系统选窗口装饰。macOS 可把内容延伸到原生标题栏；采用 `decorations: false` 的窗口需提供相应窗口控件。在实际接受拖动的空白元素上设 `data-tauri-drag-region`，该属性只作用于标记的元素。交互控件独立放置。按钮调用当前窗口 API，按用到的命令为对应窗口配置 capability。[Tauri 窗口定制](https://v2.tauri.app/learn/window-customization/) |
| WPF | 用 `WindowChrome` 划分拖动区、缩放边缘和交互控件。自绘按钮接入已有窗口命令，保留关闭到托盘等产品约定。XAML 命中测试示例见 [wpf-desktop 窗口排障](https://github.com/rockbenben/aishort-skills/blob/main/skills/wpf-desktop/pitfalls.md#windowchrome-自定义标题栏上的按钮点不动命中测试被吃掉)。 |

## 主题与滚动条

- 默认跟随系统外观；项目已有手动主题时，以用户选择为准。让窗口背景、标题栏、弹出菜单和滚动容器从同一组语义资源取色。分别定义表面、文字、选中、键盘焦点、滑块和轨道，在窗口打开时切换主题也要同步更新。
- 保留系统滚动控件的拖动、滚轮、触控板和键盘行为。自定义滑块与轨道至少达到 3:1。若浮层滚动条的轨道透明，按滑块下方的实际背景检查。视觉上收窄滑块时保留可抓取区域，尊重系统的滚动条显示偏好。正文末端和行末按钮与滚动条之间留出间距。[非文本对比度](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- **Electron / Tauri** 在主题根节点设置与当前外观一致的 `color-scheme`。需要单独配色时，在实际滚动容器使用 `scrollbar-color: var(--scroll-thumb) var(--scroll-track)`。强制颜色模式下使用 `auto`；目标 WebView 缺少该属性时保留系统绘制。[CSS 滚动条规范](https://www.w3.org/TR/css-scrollbars-1/)
- **WPF** 复用当前主题的 `ScrollViewer` 和 `ScrollBar` 样式。需要改模板时保留 `PART_Track`、可拖动的 `Thumb`、横纵方向及分页命令，高对比度下取系统画刷。长列表沿用控件内部的滚动容器，以保留虚拟化。运行时画刷切换见 [wpf-desktop 主题资源](https://github.com/rockbenben/aishort-skills/blob/main/skills/wpf-desktop/project-setup.md#界面主题与控件库)。

## 对比度与控件状态

- **按实际相邻颜色测量。** 以 WCAG 2.2 AA 的对比度阈值作为桌面样式验收基准。普通文字与背景至少 4.5:1，大字（至少 18 pt，或至少 14 pt 且为粗体）至少 3:1。用于辨认控件或状态的图标、边界和自绘焦点指示，与相邻颜色的对比度至少 3:1。把次要文字、选中项上的文字和悬停时的配色一并检查。标题栏或标签用半透明、渐变背景时，按合成后对比度最低的位置验收。[文字对比度](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [非文本对比度](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- **用文字或形状表达状态。** 错误可附文字原因，选中可用勾选标记，键盘焦点可用清楚的轮廓，与悬停和选中区分。系统高对比度下复用系统色，确认焦点轮廓和关键边界在阴影或渐变消失后依然可见。[颜色的使用](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)

## 布局与操作

- **先给内容留空间。** 工具型主窗口可借鉴 VS Code，把导航或辅助面板做成可收起区域。简单的单任务窗口直接呈现内容即可。同组控件共用对齐线和间距，强调色留给当前选择或主操作，让用户一眼找到工作位置。[VS Code 布局](https://code.visualstudio.com/docs/configure/custom-layout)
- **按使用频率分配工具栏。** 缩到最窄支持尺寸时，优先保住当前任务的主操作和窗口按钮。常用命令可分组换行，低频命令可借鉴 Firefox 收进带名称的“更多”菜单。采用纯图标时提供工具提示和可访问名称，含义不明确的图标保留文字标签。[Firefox 工具栏](https://support.mozilla.org/en-US/kb/customize-firefox-controls-buttons-and-toolbars)
- **给放大的文字留空间。** 按钮、标签页和字段标签优先用最小高度和内边距，让内容决定最终高度。设置页或确认对话框遇到长译文时，允许标签换行，约束可滚动正文的高度，让底部操作区留在显示器工作区内。菜单或对话框关闭后将焦点还给触发控件。
- **尊重减少动态效果的偏好。** 系统开启减少动态效果时，跳过非必要的滑动、缩放和位移动画。直接进入最终状态，内容、焦点和选择仍要正确更新。

## 在实际窗口验收

按改动选择场景。在桌面宿主中操作，截图用于比较对齐、间距和颜色。

| 改动 | 操作与通过条件 |
| --- | --- |
| 标题栏 | 拖动空白处，再点击相邻按钮或在搜索框里选字；只有第一种操作移动窗口。对可缩放窗口测试边缘缩放、最大化与还原，并按目标平台检查系统菜单、Windows 贴靠或 macOS 全屏。 |
| 主题或滚动条 | 打开有足够长内容的页面，在浅色、深色和系统高对比度下检查轨道、滑块与焦点。拖动滑块到末项，再用键盘翻页，确认内容可达，滚动条出现时不遮住操作。 |
| 配色或控件状态 | 在浅色与深色下测量本次修改的前景和实际背景。再启用系统高对比度，逐项确认错误、选中和焦点都能辨认。 |
| 工具栏或对话框 | 用最长的受支持译文，在最小窗口和较大文字或显示缩放下完成一次主要任务。用 Tab 进入操作区，用键盘打开并关闭菜单或对话框，确认操作可触发、焦点可见且返回合理位置。 |
| 动效 | 开启系统的减少动态效果设置，确认切换面板或关闭弹窗后，内容和焦点仍到达预期位置。 |

交付时指出改动的窗口、实际验证过的宿主和操作。仅有设计稿、截图或静态代码时，标明仍需在桌面窗口验证的行为。
