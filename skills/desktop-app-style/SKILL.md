---
name: desktop-app-style
description: >-
  Design, implement or review desktop UI for Electron, Tauri and WPF.
  适用于窗口布局、主题与控件、键盘交互、截图评审和实机界面验收。
metadata:
  version: "0.1.59"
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

先复现用户要完成的动作，例如“筛选后批量移动，再撤销”。只评截图时列出可见问题和待实测项。仅查一个控件时直接读对应指南；涉及原生窗口行为再查宿主实现，整体验收由 `desktop-app-standard` 汇总。单独安装本技能时也可按下表执行。

## 通用交互方案

| 场景 | 直接采用的做法 |
| --- | --- |
| 主题、滚动条与控件 | 沿用原生或现有主题控件，从语义资源取色，保留键盘焦点、可访问名称和系统状态样式。[主题与视觉样式](references/appearance.md) |
| 窗口与导航 | 默认使用系统标题栏。按可用内容宽度重排，保留当前选择、输入和主操作。自定义标题栏分别留出拖动区和交互区。[窗口布局与导航](references/shell.md) |
| 菜单、工具栏与快捷键 | 同一动作共用命令、作用对象和可用状态。快捷键提示取自当前绑定；自定义快捷键使用按键录制并就地提示冲突。[菜单、命令与工具栏](references/commands.md) |
| 表单与设置 | 需要提交的表单从已保存的值初始化草稿，异步回填保留已编辑字段，切换模式保留各自输入，保存时只合并改动。[表单与设置](references/forms.md) |
| 列表、搜索与拖拽 | 选择和命令使用稳定的条目标识。异步搜索与预览只接收当前请求的结果。拖动调整顺序时提供可用键盘操作的等效入口。[列表、搜索与拖拽](references/content.md) |
| 反馈与浮层 | 区分首次空库、筛选无结果与读取失败。按任务实际完成的步骤提示结果，重试前核对上次操作是否已生效。[反馈与浮层](references/feedback.md) |

对有公开 GitHub 仓库的应用，界面中至少有一处带 GitHub 图标、可访问名称的可点击入口，直接打开已确认的项目仓库主页。它可以是唯一的支持入口。

## 按宿主实施

- **Electron／Tauri。** 复用现有 HTML 控件、CSS 和命令绑定。引入新 Web 特性或遇到宿主差异时，按最低支持的 Chromium 或系统 WebView 查兼容性，可用 `modern-web-guidance` 或宿主文档；窗口行为、安全边界与配置保护查 `desktop-app-standard`。改变窗口命令、拖动区域和系统按钮时，在相应桌面壳复验。
- **WPF。** 复用 XAML 资源、控件模板、命令和自动化语义。窗口非客户区的命中测试、DPI 换算和系统贴靠可查 `wpf-desktop` 的窗口布局指南。

## 验收与交付

全面走查默认用主语言和一组常用显示条件，专项任务按指定窗口、主题、语言和尺寸。每个独立界面按需留一张代表图，多技能共用，常规走查通常十几张以内。共享模板选择不同使用场景复验。

实机验收从正常入口完成主操作，再选一个最可能失败的状态。布局看窄窗长译文，命令看选择变化，异步操作看乱序和失败，设置看关闭重开。若改动触及宿主，补查系统实际状态。每项记录宿主、触发步骤、期望、观察与未验证条件。
