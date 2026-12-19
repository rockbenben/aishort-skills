---
name: ship-check
description: >-
  Use when a tool or app has just been built, rebuilt, or changed significantly and needs pre-release quality verification: hunting reproducible code bugs, dogfooding as a first-time user to fix UX friction, or producing prioritized product and UX proposals.
  新建或翻新工具后的发版前体检：对抗性查真 bug、以普通新用户视角真实走查并修复体验卡点，或输出带点菜菜单的功能与交互改进建议。
metadata:
  version: "1.0.12"
  author: rockbenben
  dated: "2026-12-09"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/ship-check
    files:
      - check-report.mjs
      - collect.mjs
      - tests/**
      - references/report.md
      - references/code-audit.md
      - references/new-user-walkthrough.md
      - references/proposal-menu.md
---

# 发版前体检

单点故障直接定位，指定模式只做该项。全面体检按下列顺序进行，每阶段用用户语言分别汇报确认与证伪数量。只读或仅建议时均不修改，复现证据按[走查笔记](references/report.md#走查笔记)记录。`ux` 仅对已确认但未修复的问题填 `仅建议`，未验证项只进走查。

1. [code](references/code-audit.md) 逐文件检查，用正常路径、具体输入和可观察后果证伪猜想，最小修复并复验。
2. [ux](references/new-user-walkthrough.md) 从新用户入口实际操作，沿原设计修复文案、默认值、反馈与局部交互。
3. [product](references/proposal-menu.md) 复核仍存在的问题，按优先级提供选择菜单。增删功能、隐藏入口、改变习惯或增加步骤、弹窗与设置均待用户选择。

优先隔离副本和测试账号。真实数据、线上或系统改动先获明确同意并备份，结束清理本轮痕迹。各模式独立计轮，连续两轮无新增即停。code 和 ux 只计确认问题（排除偏好与不可达故障），product 计全部裁决（含 ❌），证伪另计。走查整轮未验证会中断连续计数。注明受阻与未验范围。

先在项目根运行 `node "{SKILL_DIR}/collect.mjs" --inventory`。按[自动采集说明](references/report.md)直接检查 Markdown 记录、源文件行号、测试结果及重开产物。保留已有 JSON 时运行 `node "{SKILL_DIR}/check-report.mjs" code report.json`，走查用 `ux`，建议清单用 `product`。
