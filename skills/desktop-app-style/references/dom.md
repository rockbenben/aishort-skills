# 从本地页面自动采集

在目标项目目录用 Node 22.6+ 和 Chrome 或 Edge，必要时设置 HTML_SHOT_EXECUTABLE 指向可执行文件。只对可信、隔离的测试项目运行。采集器执行页面代码，交互可能触发业务操作，页面可发送网络请求。每次启动独立临时配置并在退出后清理。目标可用本地 HTML 文件或本机回环开发服务器地址。涉及模块加载时使用本机服务器。

```sh
node "{SKILL_DIR}/collect-dom.mjs" dist/index.html window,progress --width 800 --height 620 > controls.json
node "{SKILL_DIR}/check-controls.mjs" controls.json --require window,progress
node "{SKILL_DIR}/collect-dom.mjs" http://localhost:5173 contrast --target h1 > colors.json
node "{SKILL_DIR}/contrast.mjs" --file colors.json
```

用 UTF-8 重定向并检查每步退出码。采集失败返回 2，采集成功仍须运行检查。多个场景共享参数，每项重新导航，站点存储可能保留。使用 --ready 指定等待出现的选择器，--wait 调整加载及操作后的等待毫秒数，默认 150。选择器须唯一。

| 场景 | 自动读取与选项 |
| --- | --- |
| window | --title 默认 h1，--primary 默认 [data-primary] 或显式提交按钮。读取视口与元素矩形，默认 1024 × 768 CSS 像素。 |
| scroll | --target 指定可聚焦的纵向滚动区，--content 指定内部内容。对照悬停前后位置，再从顶部依次实测滚轮、模拟触摸和 PageDown。需有足够空间完成滑动。 |
| validation | --target 默认 form。对有唯一字段 ID 和原生无效输入的表单发起 requestSubmit，检查 label 关联、焦点、值保留和 submit 事件次数。拦截默认提交，仅输出值是否相等。只用于 submit 即提交入口的表单，应用事件监听器仍会执行，独立后端写入另验。 |
| repository | 从当前目录 package.json 的 repository 获取项目，或 --repo owner/name。默认匹配 GitHub 主页链接，可用 --target 指定。读取地址、可访问树名称和可见 svg 或已加载 img。 |
| motion | --target 指定元素，--limit 指定产品减少动效的毫秒上限。切换系统偏好模拟，读取最大 CSS 动画及过渡时长，未统计延迟与循环。 |
| progress | --target 默认 progress 或 progressbar 角色。读 value、max 或对应 ARIA 属性。--percent 默认 output，纯百分数或空文本。 |
| number | --target 默认数字输入框，读边界、步长、值和 data-unit。--unit 指定期望单位，--saved 默认 output，须实际显示持久化读回数字或空文本。 |
| highlight | --target 指定含 data-source 原文和单个 mark 的纯文本容器。--query 指定首次字面匹配，--search 默认搜索输入框。 |
| icon | --target 指定按钮，--tooltip 默认 tooltip 角色。读取可访问树名称，移动指针至按钮和提示，再切换键盘焦点并发送 Esc。 |
| overlay | --target 指定带 id 的触发器，--overlay 指定初始关闭的浮层。点击打开后发送 Esc，测焦点、中心点命中及可聚焦性。 |
| dialog | 测已打开的模态框。--dialog 默认打开的 dialog，--layers 默认所有打开的 dialog，按 DOM 顺序自底向上。--destructive 和 --primary 指定危险动作与主操作。层和控件需有 id。按自然顺序测试双向 Tab 和 Esc。 |
| contrast | 单独运行。--target 指定单色文本，--role 默认为 text。只适用于无叠层的实色不透明 sRGB 文字及祖先背景，复杂场景需实际合成像素。 |

这些结果对应测试页面，不证明原生窗口状态、系统快捷键、宿主事务、服务回执或写入次数。涉及这些场景时用目标运行环境和业务测试驱动补充。无浏览器的本地测试会跳过浏览器用例，CI 要求浏览器可用。
