# 规则与验证入口

仓库根用 Node 26 按锁文件安装，运行 `npm test` 和 `npm run validate -- --changed-since <基线>`。[CI](../.github/workflows/publish-clawhub.yml)另验浏览器与 Windows。PR 只验证，推送 main 可发布。

| 范围 | 自动检查 | 仍需判断 |
| --- | --- | --- |
| 技能包 | [声明和版本](../scripts/validate-skills.mjs)、[隔离安装](../scripts/skill-installation.test.mjs) | [选路](skill-routing.md)、权限 |
| 发布 | [模板](../scripts/skill-rules.test.mjs)、[回归](../scripts/review-regressions.test.mjs) | 目标构建、旧版升级和渠道 |
| 本地 AI | [环境、ZIP、清单](../skills/local-ai-app/tests/verify.test.mjs)，独立资产表用 `--expected` | [设备、缓存和真实推理](../skills/local-ai-app/references/acceptance.md) |
| 桌面 | `--list-kinds` 查类型，`--require` 指定必测项，[占用组合](../skills/desktop-app-standard/references/collection.md)用 `--busy-matrix` | 采集来源、环境、账户范围 |
| 交付 | [文件](../scripts/check-deliverables.mjs)、[正文](../.github/workflows/check-submission.yml) | 用户影响、译文、走查真实性 |

## 自动取数与缺失输入

验证时追加 `--require ship-check,release-notes` 可要求本轮输入。NO INPUT 表示未验，历史文件不能替代。浏览器和事件正文单报，Release 正文在发布后检查。

优先用项目原文件。兼容目录 `deliverables/` 下支持 `contrast/*.json`、`controls/*.json`、`release-notes/<版本>/*.md`、`ship-check/<模式>/*.json` 和 `md-web/*.md`。私密草稿留在仓库外。

上传失败核对 CLI、包和协议。ClawHub 审核变化时对齐版本、摘要和 scan、verify 时间。
