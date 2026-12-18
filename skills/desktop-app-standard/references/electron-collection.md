# Electron 主进程自动采集

在可信的隔离测试主进程加载随包模块。使用已创建的 BrowserWindow 和本批发布文件，不开放调试端口，不向渲染器暴露 Node。下例放在页面导航完成后。把模块路径换成安装位置，结果文件使用新的临时路径。

```js
import {once} from 'node:events'
import {writeFileSync} from 'node:fs'
import {observeWindow} from './scripts/observe-electron.mjs'

if (win.webContents.isLoadingMainFrame()) await once(win.webContents, 'did-stop-loading')
const row = await observeWindow(win, [process.resourcesPath + '/app.asar'])
writeFileSync('runtime.json', JSON.stringify([row]), {flag:'wx'})
```

在应用根运行 `node "{SKILL_DIR}/scripts/check-evidence.mjs" runtime.json --require electron`。缺少页面策略、危险偏好设置、打开开发工具或发现令牌特征会失败。检查当前 webContents 的偏好、开发工具和文档 head 中的 CSP。HTTP 方式可将同次导航最终响应的 onHeadersReceived 详情作为第三参数，不要替换应用已有监听器。只输出策略摘要，策略是否生效、是否充分需另核。发布文件按原始字节扫描 GitHub 与 npm 常见令牌前缀，不覆盖加密、压缩、拆分或未指定文件。

同一模块另提供以下接口，把返回值追加到记录数组即可。

- `observeIpc(event, command, allowedOrigins, allowedCommands)` 在真正执行业务操作的处理器中使用，自动取发送帧来源。传入实际命令和独立许可列表，不支持不透明来源。
- `observeExternal(url, origins)` 在实际外链调用处读取目标，只保留协议和主机。传入获准 HTTPS 来源列表。
- `await observeNoUpdate(updater, operation, readFeedback)` 在一次隔离的动态更新查询期间监听 download-progress、update-downloaded、before-quit-for-update 和 error。operation 执行原有操作并返回实际 HTTP Response，readFeedback 等到界面稳定后读取状态标识。只适用于已接入这些事件且有自身错误处理的更新器，事件统计不能发现未触发事件的调用。

设置 DESKTOP_TEST_ELECTRON 为本机 Electron 可执行文件绝对路径后运行 `node --test "{SKILL_DIR}/tests/observe-electron.test.mjs"` 可附加真实窗口测试。
