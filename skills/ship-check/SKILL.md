---
name: ship-check
description: >-
  Use when a tool or app has just been built, rebuilt, or changed significantly and needs pre-release quality verification: hunting reproducible code bugs, dogfooding as a first-time user to fix UX friction, or producing prioritized product and UX proposals.
  新建或翻新工具后的发版前体检：对抗性查真 bug、以普通新用户视角真实走查并修复体验卡点，或输出带点菜菜单的功能与交互改进建议。
metadata:
  version: "1.0.3"
  author: rockbenben
  dated: "2026-12-09"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/ship-check
    files:
      - references/code-audit.md
      - references/new-user-walkthrough.md
      - references/proposal-menu.md
---

# 发版前体检

沿用用户语言。已知单点故障直接定位，指定模式只做该模式。全面体检默认 code → ux → product，每阶段独立汇报新确认和证伪数量。只读或仅建议时禁用直修。product 可复用 ux 的操作记录，先确认问题在修复后的版本仍存在。

- [code](references/code-audit.md) 逐文件查源码，最小修复正常流程可达的缺陷。
- [ux](references/new-user-walkthrough.md) 从新用户入口实操，沿现有风格直修文案、反馈、默认值、入口和明显异常的局部交互。
- product 复用[走查](references/new-user-walkthrough.md)，给出[裁决与回复菜单](references/proposal-menu.md)，等用户选择。删除或隐藏功能、改变习惯、新增步骤、弹窗、设置和功能均留作建议。

## 共同边界

先隔离到临时副本、测试账号与测试服务。涉及真实数据、线上或系统设置须先取得明确同意并备份，结束清理本轮痕迹。尊重只读或仅建议范围。

逐条尝试证伪，给出具体输入、正常到达路径和可观察后果。排除纯偏好、刻意损坏配置和不可达情况。优先小改，改后复查回归，连续两轮没有新确认且值得处理的问题即停。实际操作受阻先尝试隔离验证，注明验证边界。
