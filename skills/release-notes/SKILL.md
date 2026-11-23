---
name: release-notes
description: >-
  Use when drafting or reviewing GitHub Release notes from git tags, diffs, PRs, or
  existing drafts. 起草或审阅 GitHub 发布说明 / 版本更新说明。Do NOT use for creating
  git tags, running build/release CI, code review, or writing marketing announcements.
metadata:
  version: "1.5.4"
  author: rockbenben
  dated: "2026-11-24"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/release-notes
---

# GitHub Release 发布说明

## 核心约束

- **默认只读交付**：起草或审阅均交付可直接粘贴的 Markdown；仅在用户明确要求更新远端 GitHub Release 时，才沿用项目发布流程写入并在完成后回读对应 tag 正文确认。
- 审阅用户提供的草稿时，可直接依据原文调整措辞和版式。新增或更正行为描述时，用 diff、PR、变更记录或发布产物核实；仍有疑问的写在正文之外。

## 执行流程

### 1. 确认发布范围与取证

- 优先采用用户指定的对比范围；未指定时，从同一发布线的上一个已发布版本对比到目标 tag（草稿可用目标分支 `HEAD`）。
- 已有 changelog、PR 列表或 GitHub 自动生成说明仅作底稿；用 `git log <上一版>..<本版> --oneline` 定位线索，用 `git diff <上一版> <本版>` 核对真实行为变化。
- **首次发布**：直接基于目标版本的核心功能、平台支持与上手要求编写，不强行对比旧版本。

### 2. 组织面向读者的正文

- **优先级排序**：兼容门槛、破坏性变更与迁移动作置于最前；新增功能写清用途、入口与重要默认值；修复写清原有症状与触发条件。
- **高信噪比裁剪**：合并重复条目，略过对使用者无影响的内部重构与实现细节；小版本用几条短句即可，变化多时按功能或用户任务分组。
- **语言与版式**：优先遵循用户本次指定的语言和版式。可参考项目近期 Release 选择语言和组织内容。
  - 单语正文直接从内容开始。
  - 多语正文包含英文时，先写完整的英文版，再写其他语言版本，即使以往版本采用其他顺序。各语言版本的事实保持一致。
  - 默认省略 `English`、`中文` 等语言标题。需要分隔时可用 Markdown 分隔线或各语言对应的内容标题。

### 3. 补齐产物指引与交付

- **下载与校验（按需）**：需要解释选包、升级或校验时，严格依据实际发布产物补充；可在末尾附对应范围的 `Full Changelog` 链接。
- **审阅模式**：审阅已有正文时，优先修正事实偏差、遗漏的破坏性变更和升级指引，尽量保留原作者的表达习惯。
- **交付输出**：输出可直接粘贴的 Markdown 正文，并将待核实事实单独附在正文之外。

## 示例参考

如 [Repo Radar v1.5.2](https://github.com/rockbenben/repo-radar/releases/tag/v1.5.2)（对比上一正式版 v1.4.0）：先提醒 macOS 最低版本升至 13 及旧命令模板管道迁移，再说明默认关闭的自动拉取/版本检查与应用内更新支持平台，最后在下载区按系统与架构指引选包。
