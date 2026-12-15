# ClawHub 上传与审核排查

## 上传被拒绝

[md-web 1.3.7 失败记录](https://github.com/rockbenben/aishort-skills/actions/runs/43200191940/job/131122905754) 的纯文本 Forbidden 带有 Vercel 拒绝标识。[曾成功发布的 1.3.2](https://github.com/rockbenben/aishort-skills/actions/runs/42619859074/job/129169642919) 中 docsify.min.js 与失败提交的 Git 内容相同。886930f 引入的旧 CLI 0.8.0 通过 multipart 一次上传，携带该库时触发拒绝。比较文件时先排除工作区 CRLF 差异。

核对实际 CLI、协议和打包清单。校验与发布使用 clawhub@latest 的 listSkillFiles。运行 [发布回归](../scripts/review-regressions.test.mjs) 检查原始字节、上传凭证、逐文件上传和 JSON 提交。避免为通过扫描删除功能或混淆源码。

## 解析不完整

按版本保存 scan、verify、artifact SHA256 与 checkedAt。分别记录源码行为、静态覆盖、人工复核和平台最终状态。AE1、static_parse_limit 或 opaque_content 表示需要检查覆盖缺口。追踪模板、依赖、网络目的地、凭据和写入路径，复现行为后再定性。

2026-11-15 将 Tauri 工作流、Bash 和资产验证模块分开后，[1.1.22 的扫描](https://clawhub.ai/api/v1/skills/nextjs-to-tauri/scan?version=1.1.22) 显示通过，但[完整报告](https://clawhub.ai/api/v1/skills/nextjs-to-tauri/verify?version=1.1.22) 的 20 个组件仍有 7 个 JS 组件只完成部分解析。[发布记录](https://github.com/rockbenben/aishort-skills/actions/runs/43720834865) 可用于核对构建来源。

## 审核状态变化

同一摘要曾在首次 Pass 后约 148 秒变为 Review。复查原版本的时间与摘要，保留前后证据；观察窗口不能保证未来状态。申诉前区分真实缺陷、误报和无法核验的覆盖缺口。历史逐项记录见 Git 提交 e98b58c 的 docs/clawhub-*.md。
