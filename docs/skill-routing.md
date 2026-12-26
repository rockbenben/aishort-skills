# 技能路由

判断输入、意图和外部影响。修改 description 后用相邻请求复核选路，关键词命中无法证明选择正确。

| 容易混淆的请求 | 选择依据 |
| --- | --- |
| 翻译问候 / 核对合同歧义 | 日常翻译直接做。指定 DeepL 或误译代价高且有歧义时选 deepl-translate-node，先核对外发授权。 |
| 本地预览 / 分享链接 / 初始化桶 | 仅后两者用 md-web。公开单篇、覆盖共享查看器、改保留期分别判断授权。 |
| HTML 卡片 / SVG 或 PNG 转图标 / 修照片 | 前两者分别用 html-shot 的 render 和 icons。修照片用图像编辑工具。 |
| 首次封装 Next.js / 已有桌面应用 | 确认能静态导出，保留构建期 Server Components。无 WebView2 的 Windows 选 nextjs-to-electron，Next.js 16 到 Tauri 2 选 nextjs-to-tauri。依赖运行时 SSR 时先查阻碍。 |
| 桌面整体验收 / 样式 / WPF 故障 | desktop-app-standard 按应用归并共享 CI，单查 SDK 用 --dotnet。主题、标题栏、截图评审用 desktop-app-style。WPF 原生热键、DPI 与自启用 wpf-desktop。 |
| 本地推理 / 桌面壳 / 通用走查 | 模型加载、Python 便携包首启或真实推理选 local-ai-app。桌面安装与更新选 desktop-app-standard。通用产品体检选 ship-check，涉及模型时单列推理证据。 |
| 全面检查 / 指定窗口截图 | 默认主语言和一套显示条件，已有证据复用。专项按指定窗口、语言和主题取样。截图只能判断可见状态。 |
| 写发布说明 / 打标签 | release-notes 按指定版本区间起草或审阅。发版操作走项目流程。 |
| 发版前体检 / 已知单点故障 | ship-check 按 code、ux、product 分阶段，用户只要建议时选 product。单点故障直接定位。 |
