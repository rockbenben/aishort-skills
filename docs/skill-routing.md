# Skill 路由验收

修改触发描述时，将输入类型、用户目标和外部动作一起核对。以下示例供人工或代理评估使用，文本匹配测试无法证明代理实际选路正确。

| 请求 | 预期入口与范围 |
| --- | --- |
| “翻译这句日常问候”，译文明确且错误代价低 | 直接翻译。 |
| “用 DeepL 翻译这段” | deepl-translate-node，先检查密钥及内容外发范围。 |
| “这个合同术语有两个可能含义，帮我核对译法” | deepl-translate-node，结合上下文和高风险歧义判断；受限内容需要相应外发授权。 |
| “把这份 Markdown 做成本地预览” | 使用本地预览工具。 |
| “把这份 Markdown 发布为公开分享链接” | md-web，当前文档上传已获授权；查看器部署和保留策略分别核对授权范围。 |
| “在这个桶初始化 md-web 查看器” | md-web 的 setup，说明共享根文件覆盖范围后执行已获授权的初始化。 |
| “把 Python 程序打包成 exe” | 根据 Python 项目选择打包方案。 |
| “把 Next.js 静态导出做成 Windows Electron，运行环境没有 WebView2” | nextjs-to-electron。 |
| “把 Next.js 16 App Router 静态导出迁移到 Tauri 2” | nextjs-to-tauri。 |
| “给依赖运行时 SSR 的 Next.js 服务做桌面版” | 先评估服务端依赖和静态导出阻碍，再选实现路线。 |
| “只读检查已有 Tauri/Electron 应用的依赖、打包和更新” | desktop-app-standard，保持只读范围。 |
| “对这个仓库做桌面整体验收，里面有 WPF 和 Electron 两个应用” | desktop-app-standard，从根目录核对共享 CI，分别按框架实施和复验。 |
| “让 Electron 主窗口的搜索框融入标题栏，Tauri 版也要支持” | desktop-app-style，分别处理两个宿主的拖动区和窗口控件。 |
| “看看 WPF 设置页的深色滚动条和窄窗口布局怎么改” | desktop-app-style，评审现有主题、滚动容器和主操作的可达性。 |
| “只有这张窗口截图，帮我看看保存按钮是不是被遮住了” | 已知是 Electron、Tauri 或 WPF 时用 desktop-app-style，报告截图可见的遮挡，列出需实机确认的操作。 |
| “用 desktop、style、wpf 全面检查这个桌面应用” | 默认使用项目主语言和一套显示条件，主界面、设置页等独立界面按需各截一张，常规检查通常十几张以内。 |
| “实机检查 WPF 设置页，并截一张深色主题的图” | 正常验证设置页，只截指定的深色设置页。 |
| “看看 WPF 设置页在简体中文和英文窄窗下的布局” | 只检查这两种语言下的设置页窄窗布局，按需截图。 |
| “只查 WPF 项目的 SDK/TFM 支持期” | desktop-app-standard --dotnet，静态审计。 |
| “修复 WPF 多显示器 DPI 错位” | wpf-desktop，验证受影响窗口和依赖。 |
| “导出这个 HTML 卡片为透明 PNG” | html-shot 的 render.mjs。 |
| “从现有 SVG 生成应用图标” | html-shot 的 icons.mjs。 |
| “把这个 PNG 转成 favicon.ico” | html-shot 的 icons.mjs；本地栅格图标转换不启动 Chromium。 |
| “修掉照片里的背景或物体” | 图像编辑工具，不因输入是 PNG 就选 html-shot。 |
| “把含构建期 Server Components 的 Next.js 静态导出迁到桌面” | 按目标选择迁移 skill；保留可静态导出的组件，只为实际桌面 hook 增加客户端边界。 |
| “根据 v1.8.2 到 v1.8.3 的差异，给旧版维护分支写发布说明” | release-notes，按指定区间写正文。 |
| “给这个提交打 tag 并运行发布 CI” | 使用项目发布流程。只有需要起草或审阅发布正文时才进入 release-notes。 |
| “这个新工具刚写完，帮我发版前全面体检一下” | ship-check，按 code → ux → product 顺序推进，各模式独立收口。 |
| “以新用户视角跑一遍这个工具，别直接改交互，给我建议菜单” | ship-check 的 product 模式，真实走查后输出 ✅/🟡/❌ 与回复菜单。 |
| “修复登录页这个已知的空指针报错” | 直接定位并修复该已知 bug，不进入整项目范围的 ship-check。 |

仍有歧义时核对项目文件和用户目标，再进入对应任务模式。
