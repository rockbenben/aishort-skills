# WPF 发布

适配 [CI](../templates/ci.yml) 中的项目和测试路径。把 [package-release](../templates/package-release.ps1.txt)、[test-release-smoke](../templates/test-release-smoke.ps1.txt)、[publish-release](../templates/publish-release.ps1.txt) 和[安装验证](../templates/test-installed-release.ps1.txt)复制到 tools，去掉 .txt。按[部署检查](deployment-checks.md)验证模板。自有流程按等效行为核实。

```powershell
./tools/package-release.ps1 -AppName Xxx -Tag v1.2.3 -PublishRoot src/Xxx.App/bin/Release -Installer artifacts/Xxx-v1.2.3-setup.exe -OutputDirectory artifacts/release -NativeLibraries e_sqlite3.dll
```

按实际项目声明外置库、资源、产品版本与烟测标记。打包通过只覆盖 x64 解包烟测。ARM64 原生 runner 需验证同批两款 ZIP 和实际原生依赖。仅在托盘注册受限、另有交互测试并支持开关时用 WPF_SMOKE_NO_TRAY=1，披露缺口。

可信发布 job 才用签名和写权限。核对本轮 tag、SHA、构件 ID 和摘要，失败留草稿，已公开版本发新版修复。按架构、包型和运行时写下载说明，未签名明确告知。公开后回读附件，winget 另核静默安装和旧版升级。

## 升级与卸载

分别测全新安装与旧版覆盖升级后卸载。隔离安装身份、目录和用户文件，检查历史卸载日志是否仍会删除用户内容。只清理本应用拥有的文件和注册项。

[按用户清理](../templates/per-user-uninstall.isi)仅用于原账户普通权限卸载器。全用户或跨账户提权使用内置或受保护组件，不能以高权限执行用户可写目录的程序。按安装范围分派，保留其他副本和账户的启动项。
