# 规则与验证入口

在仓库根用 Node 26，按锁文件安装后运行 `npm test` 与 `npm run validate -- --changed-since <基线>`。[发布工作流](../.github/workflows/publish-clawhub.yml)还负责浏览器和 Windows 验证。PR 只验证，main 推送可发布变更技能。

| 需要确认 | 可执行依据 | 仍需判断 |
| --- | --- | --- |
| 本地 AI 交付 | [隔离检查测试](../skills/local-ai-app/tests/verify.test.mjs)、[验收路径](../skills/local-ai-app/references/acceptance.md) | 模型质量、真实设备、缓存与联网条件 |
| 入口与发布包 | [版本、声明及资源](../scripts/validate-skills.mjs)、[隔离安装](../scripts/skill-installation.test.mjs) | [选路](skill-routing.md)、权限与任务边界 |
| 模板与发布 | [规则测试](../scripts/skill-rules.test.mjs)、[回归测试](../scripts/review-regressions.test.mjs) | 目标应用的实际构建、历史用户升级和发布渠道 |
| 桌面记录 | 三个桌面技能的检查器支持 `--list-kinds`，安装测试比对随包样例与规则集合 | 按项目承诺用 `--require` 指定必测类型，核实来源和环境 |
| 文件与正文 | [文件发现](../scripts/check-deliverables.mjs)、[正文检查](../.github/workflows/check-submission.yml) | 实际用户影响、翻译语义和走查真实性 |

## 自动取数与缺失输入

用 `npm run validate -- --changed-since HEAD --require ship-check,release-notes` 强制本次变更提供指定输入。未指定时 NO INPUT 表示未验。历史文件仍检查，不能充当本轮证据。浏览器测量和事件正文单独报告，Release 事件在发布后执行。

优先检查项目原有文件。兼容路径以 `deliverables/` 为根，支持 `contrast/*.json`、`controls/*.json`、`release-notes/<版本>/*.md`、`ship-check/<模式>/*.json` 和 `md-web/*.md`。私密草稿留在仓库外。

上传失败时核对 CLI 版本、包内容与传输协议。ClawHub 审核结果变化时，先对齐版本、摘要及 scan 与 verify 的时间，再判断是否漏检。
