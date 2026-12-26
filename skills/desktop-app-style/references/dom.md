# 选择采集方式

## 浏览器

仅对可信隔离页面使用 Chrome 或 Edge。页面会执行脚本、发起网络请求和业务操作。模块页面使用回环服务器。用 `node "{SKILL_DIR}/collect-dom.mjs" --help` 查场景参数。替换唯一选择器，异步页面用 --ready 等待。每步检查退出状态，使用独立 UTF-8 输出。

```sh
node "{SKILL_DIR}/collect-dom.mjs" dist/index.html window,progress --width 800 --height 620 > controls.json
node "{SKILL_DIR}/check-controls.mjs" controls.json --require window,progress
node "{SKILL_DIR}/collect-dom.mjs" http://localhost:5173 contrast --target h1 > colors.json
node "{SKILL_DIR}/contrast.mjs" --file colors.json
```

[采集器](../collect-dom.mjs)还支持 scroll、validation、repository、motion、number、highlight、icon、overlay 和 dialog。按页面指定 --target。对比度单独测量，复杂背景另取合成像素。系统快捷键、实际写入、回执和焦点来源需要宿主证据。

对比度采集要求目标或祖先有不透明的纯色背景。若一直透明到根元素，窗口底色取决于宿主，采集器会退出并提示取样。用实际窗口的合成前景与背景色运行 contrast.mjs，避免假设白底。

## Windows 原生窗口

在同权限交互桌面，用 Windows PowerShell 5.1、目标进程和真实 UIA 标识。多窗口指定 -Hwnd，-Json 仅采集。DWM 和 UIA 矩形无法证明无遮挡。

```powershell
powershell.exe -NoProfile -Sta -File "{SKILL_DIR}/collect-window.ps1" -ProcessId 4321 -ActionId Save -TitleId Heading
```
