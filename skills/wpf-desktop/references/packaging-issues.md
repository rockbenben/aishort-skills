# 构建、发布与更新故障

## 测试工程引用 App 就报 NETSDK1151

先检查发布属性是否写在 csproj，导致测试引用了自包含可执行工程；这些属性也会影响日常 build/run。将 `RuntimeIdentifier`、`SelfContained`、`PublishSingleFile` 移入 [pubxml](project-setup.md#发布四份-pubxmlx64--arm64--自包含--框架依赖csproj-一个发布属性都不放)。该节也统一说明压缩、原生库提取和独立输出目录；`NETSDK1176` 则检查是否为框架依赖包启用了单文件压缩。不在测试工程再补一套相反属性。

## 开了 ReadyToRun 反而更慢

压体积别往 `PublishTrimmed` 和 NativeAOT 上想，[微软官方文档](https://learn.microsoft.com/dotnet/core/deploying/trimming/incompatibilities)写得很直接：WPF 大量用反射，裁剪后几乎跑不起来，所以 .NET SDK 里 WPF 的裁剪支持是关闭状态。剩下的就只有 `EnableCompressionInSingleFile` 和 `PublishReadyToRun`，后者默认别开。

压缩也有启动时解压成本，需一起测量包体积与启动时间。[官方说明](https://learn.microsoft.com/dotnet/core/deploying/single-file/overview#compress-assemblies-in-single-file-apps)。压缩可用范围按 [pubxml 配置](project-setup.md#发布四份-pubxmlx64--arm64--自包含--框架依赖csproj-一个发布属性都不放)执行。

比较 R2R 开关前后的产物大小与启动耗时，并分开测首次解包、冷启动和热启动；不要无条件丢弃第一次运行，它可能正是需要优化的用户场景。热启动对照先稳定缓存状态，冷启动则控制相同条件。

框架程序集已有预编译映像，额外收益取决于应用代码在启动路径中的占比。按各发布 profile 分别决定，只有收益足以抵消体积与构建成本时才启用；取舍说明留在项目配置附近。

## 文档里的体积数字，发两版就对不上了

文档说明自包含版与框架依赖版的使用差异，确切包大小链接发布资产列表。避免在多语言 README 中复制每版都会变化的大小；需要讨论构建选项收益时，用同一条件的增量对照。

## 版本号发出去还是上一版

发布物的版本号别写死在 csproj 里，手写的字面量一定会忘记改。从 git tag 取：

```xml
<Target Name="VersionFromGitTag" BeforeTargets="GetAssemblyVersion"
        Condition="'$(Version)' == '$(VersionFallback)'">
  <Exec Command="git describe --tags --abbrev=0" ConsoleToMSBuild="true"
        IgnoreExitCode="true" StandardOutputImportance="low">
    <Output TaskParameter="ConsoleOutput" PropertyName="_GitTag"/>
    <Output TaskParameter="ExitCode" PropertyName="_GitTagExit"/>
  </Exec>
  <PropertyGroup Condition="'$(_GitTagExit)' == '0'">
    <Version>$(_GitTag.TrimStart('v'))</Version>
  </PropertyGroup>
</Target>
```

两道 `Condition` 都是承重的，但**不是**因为「Target 内部的 PropertyGroup 会覆盖命令行传进来的全局属性」：`-p:` 传进来的是全局属性，工程内的赋值盖不掉它（除非在 `<Project>` 上写 `TreatAsLocalProperty`），所以「旧 tag 顶掉新版本号」这件事本来就不会发生。它们各自防的是别的：外层 `'$(Version)' == '$(VersionFallback)'` 让 CI 传了 `-p:Version` 时整个 Target 跳过，省掉白跑的一趟 `git describe`；内层 `'0'` 管没有 tag 的场合，少了它 `_GitTag` 就是空串，`<Version>` 被赋成空值，csproj 里那个 `$(VersionFallback)` 当场作废。

`IgnoreExitCode` 也别写成 `ContinueOnError`，后者只是把失败降级成警告，仍然每次构建刷两条 MSB3073，而仓库里没有 tag 是 CI 的常态，浅克隆默认就不带 tag。CI 里记得给 checkout 加 `fetch-depth: 0`，否则拿不到 tag。

## XAML 写错了却一路带到发版

编译成功没有覆盖所有窗口的懒加载 XAML；按 [smoke 实现及 CI 判定](dev-switches.md#--smokeci-里防-xaml-错误带到发版)逐窗构造与布局。

## 更新缓存里有 exe，却可能是上次中断留下的半成品

直接解压到最终版本目录，下次只凭 `File.Exists` 命中缓存，会把未完成提取的文件报告成可用。并发检查也可能互相覆盖暂存文件。另一个容易混淆的分支是把所有 HTTP 404 都当作「没有新版」：元数据不存在与发布资产缺失应分别处理。

在同卷唯一暂存目录内完成下载、校验与提取，确认预期 exe 后再移动到最终目录。既有缓存需要完成标记及内容核验；本地摘要能检查意外损坏，不能代替可信来源验证。替换无效旧缓存时保留恢复路径，失败后清理本次暂存目录。进程内并发用互斥保护；它不覆盖多进程竞争，先核对应用的单实例边界。

用 HTTP 替身与临时目录覆盖中断缓存、篡改、提取失败后的重试、并发调用及不同阶段的 404。不要在测试中执行下载内容，或覆盖用户正在运行的 exe。

## 安装后应用名称在系统列表中带有「version xx」

检查 Inno Setup 是否缺少 `UninstallDisplayName`；配置只保留在 [Inno 要点](project-setup.md#inno-setup-6-最佳实践配置要点)，修改后核对系统应用列表中的实际名称。
