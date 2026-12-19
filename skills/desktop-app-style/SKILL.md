---
name: desktop-app-style
description: >-
  Design, implement or review desktop UI for Electron, Tauri and WPF.
  适用于窗口布局、主题与控件、键盘交互、截图评审和实机界面验收。
metadata:
  version: "0.1.67"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/desktop-app-style
    files:
      - contrast.mjs
      - check-controls.mjs
      - collect-dom.mjs
      - chromium.mjs
      - collect-window.ps1
      - references/dom.md
      - references/native-window.md
      - tests/**
      - references/checks.md
      - references/coverage.md
      - references/observations.json
      - references/appearance.md
      - references/shell.md
      - references/commands.md
      - references/forms.md
      - references/content.md
      - references/feedback.md
---

# 桌面应用样式

从目标系统、指定窗口和用户动作开始。设计给出布局与状态，实施沿用控件库。整体验收可交 desktop-app-standard 汇总。

## 通用交互方案

- [主题](references/appearance.md)沿用语义色、系统状态、键盘焦点和可访问名称。
- [窗口](references/shell.md)核对尺寸、缩放、恢复与导航，保留系统操作。
- [命令](references/commands.md)让菜单、快捷键和工具栏共用目标及可用状态。录制快捷键时提示冲突。
- [表单](references/forms.md)从已存值初始化草稿，异步回填保留编辑，分模式暂存，仅合并改动。
- [列表](references/content.md)用稳定标识，丢弃过期结果，拖拽提供键盘替代。
- [反馈](references/feedback.md)区分空库、无匹配和失败，重试前查实际完成状态。

公开 GitHub 项目提供带图标和可访问名称的仓库主页入口。Electron／Tauri 按最低 Chromium 或 WebView 复验窗口命令与拖动区。WPF 复用 XAML 资源，非客户区、DPI 和贴靠查 wpf-desktop。

## 验收与交付

- 仅评审已有截图时，指出可见问题，把键盘操作、异步行为等无法从图中确认的事项列为待实测。
- 实机验收默认使用主语言和常用显示条件，专项只查指定窗口。先完成主操作，再试窄窗长译文、选择切换、异步乱序或设置重开等高风险状态。记录宿主、步骤、预期、观察和未验证条件。
- 仅按要求采集截图，每个独立界面选代表图，跨技能复用。

有实测颜色时，交付前用实际叠加后的前景和背景运行 `node "{SKILL_DIR}/contrast.mjs" text "#222222" "#ffffff"`。大字用 `large`，关键边界用 `control`。

## 在目标项目运行

优先从[HTML、CSS 和运行中的页面](references/dom.md)或 [Windows 原生窗口](references/native-window.md)自动采集。仅业务内部状态和无法直接观测的操作需要另接宿主记录。

使用 Node.js 22.6+，将 `{SKILL_DIR}` 替换为本技能的安装目录。按实测范围生成[交互与颜色记录](references/checks.md)。各命令独立运行，无需安装 npm 包。

```sh
node "{SKILL_DIR}/check-controls.mjs" desktop-controls.json
node "{SKILL_DIR}/contrast.mjs" --file contrast.json
node --test "{SKILL_DIR}/tests/*.test.mjs"
```

前两条检查目标项目提供的数据。退出 0 表示所提供的记录通过，1 表示违反规则，2 表示输入无效或缺少必测类型。第三条只回归检查器本身。CI 中按[规则清单与人工判断](references/coverage.md)选择适用场景，例如给第一条追加 `--require command,activation`，防止应测类型缺失。
