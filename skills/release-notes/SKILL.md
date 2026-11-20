---
name: release-notes
description: >-
  Draft or review GitHub release notes from tags, diffs, PRs, or existing notes. Use for 发布说明 and 版本更新说明.
metadata:
  version: "1.5.1"
  author: rockbenben
  dated: "2026-11-21"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/release-notes
---

# GitHub Release 发布说明

1. **确认本次发布范围。** 优先用用户给的范围，否则从同一发布线的上一个实际发布版本比到目标 tag。草稿可用目标分支的 `HEAD`。已有 changelog、PR 或 GitHub 自动生成的说明都可以作为底稿。用 `git log <上一版>..<本版> --oneline` 找线索，用 `git diff <上一版> <本版>` 核对行为。首发直接看目标版本的功能和上手要求。
2. **写读者需要知道的变化。** 把兼容门槛和迁移动作放在前面。新增功能写清用途、入口和重要默认值，修复写清原来的症状和触发条件。合并重复条目，略过对使用没有影响的实现细节。小版本几条短句就够，变化多时按功能或用户任务分组。参考项目近期 Release 选择语言和版式。中英双语正文先英文后中文，确保两版事实一致。默认英文直接进入正文，中文节用 `## 中文` 标出。需要同时标明两节时，可给英文节加同级的 `## English`。正文较长时，可在开头放一条跳转到中文节的链接。单语正文直接从内容开始。
3. **按需补链接和交付。** 需要解释选哪个安装包、如何升级或校验时，依据实际产物补充。可在末尾放对应范围的 `Full Changelog`。交付可直接粘贴的 Markdown，待核实的事实单独列出。审阅已有正文时优先修正事实和升级指引，保留原有写法。明确要求更新 GitHub Release 时，沿用项目发布流程并回读对应 tag 的正文。

例如，Repo Radar v1.5.2 从上一份正式发布 v1.4.0 算起。先提醒 macOS 最低版本升至 13，再说明旧命令模板里的管道要移到脚本中。接着写自动拉取和版本检查都默认关闭，以及哪些平台可以在应用里更新。下载区帮助读者按系统和架构选包。[Repo Radar v1.5.2](https://github.com/rockbenben/repo-radar/releases/tag/v1.5.2)
