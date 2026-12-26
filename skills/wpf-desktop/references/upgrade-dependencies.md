# 依赖升级

新建与整体升级采用 net10.0-windows LTS、稳定 .NET 10 SDK 和 Desktop Runtime。保留需要的 Windows 平台后缀及共享库承诺。局部任务先判断框架迁移是否在范围内。分别核对[微软通道](https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json)、构建目录 dotnet --version 和实际发布运行时。

只读或锁版要求优先。允许改动时将已采用的[建议组件](project-setup.md)升至目标线最新兼容稳定版，含必要大版本迁移。其他依赖按范围升级兼容补丁和次版本。整体检查共享库、测试、CI 与安装器，局部沿受影响路径查。区分包名和版本，例如 xunit.v3。

按实际 NuGet 源和中央版本配置更新，传递风险先升级引入方。锁文件先用 restore --force-evaluate 审阅，再用 restore --locked-mode 验证。[复查包源和发布配置](deployment-checks.md)，按架构运行 Release 测试、受影响窗口和实际原生依赖。说明版本前后值、不可用源及阻碍。
