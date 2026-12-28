<h1 align="center"><img src="public/clock.svg" width="38" alt="" align="absmiddle"> Focus Timer</h1>

<p align="center">
  <strong>学到一半，也能把这段时间单独记下来。</strong><br>
  悬浮倒计时 · 秒表 · 按科目统计 · 数据保存在本机
</p>

<p align="center">
  <a href="https://camuconital.github.io/focus-timer/"><img src="docs/web.svg" height="42" alt="打开网页版"></a>
  &nbsp;
  <a href="https://github.com/Camuconital/focus-timer/releases/latest/download/FocusTimer.exe"><img src="docs/windows.svg" height="42" alt="下载 Windows 版"></a>
</p>

[![网页版实拍。数学计划 3 小时，已学 90 分钟，悬浮胶囊和主窗口都能单独保存这一段。](docs/preview.png)](https://camuconital.github.io/focus-timer/)

我做这个小工具，是因为经常给数学留出 3 小时，学到一半却要去做科研。我想知道今天到底学了多久，也想在休息回来时接着上一次的进度。

## 选一个适合你的版本

| 你想做什么 | 从这里开始 | 使用方式 |
| --- | --- | --- |
| 现在就试试 | [打开网页版](https://camuconital.github.io/focus-timer/) | 无需注册，打开就能用 |
| 看书、写代码时让计时器留在屏幕角落 | [下载 FocusTimer.exe](https://github.com/Camuconital/focus-timer/releases/latest/download/FocusTimer.exe) | Windows 10 / 11 x64，双击运行，可跨应用置顶 |
| 断网也能用 | [下载 FocusTimer.html](https://github.com/Camuconital/focus-timer/releases/latest/download/FocusTimer.html) | 保存这个文件，用浏览器打开 |
| 查看或修改代码 | [获取源码](#获取源码) | 下载 ZIP 或用 Git 克隆 |

[更新日志与校验文件](https://github.com/Camuconital/focus-timer/releases/latest) · [操作说明](docs/interaction.md) · [反馈问题](https://github.com/Camuconital/focus-timer/issues)

## 一天里的三段学习

1. **科研 1 小时。** 原来计划 3 小时，做完 1 小时就想换任务。点「新计时」，将本段命名为「科研」，再「保存并新建」。下一轮可以重新选时长。
2. **数学 90 分钟。** 计划 3 小时，学到一半想休息。直接点「记入今天」并确认。今天的数学增加 90 分钟，倒计时还剩 90 分钟。
3. **英语 25 分钟。** 没有时间计划就切到「秒表」，点「开始」。读完后先「记入今天」，再点「重置」归零。今天合计 **2 小时 55 分钟**。

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/stopwatch-still.png">
    <img src="docs/stopwatch.png" width="48%" alt="秒表演示。暂停后点重置，立即归零。再点撤销重置，恢复 25 分钟的进度。">
  </picture>
  &nbsp;
  <img src="docs/summary.png" width="48%" alt="深色模式下的学习统计。数学 90 分钟、科研 60 分钟、英语 25 分钟。">
</p>

- **切换模式**会暂停原来的计时。倒计时和秒表各自保留进度，回来点「继续」。
- **重置秒表**可以在运行中或暂停后操作。已保存的记录不会清空，未保存的时长不会自动入账。下次启动秒表前可点「撤销重置」。
- **分段保存**只统计上次确认后新用的时间。中途忘记暂停，可以在保存时扣除休息时间。点击「今日已记」查看日、周、月统计，展开学习记录可删除误记条目。

## 忘记开计时器了？

在「今日已记」旁点 **＋ 补记时长**，选择或输入科目，再点「记入今天」。默认填好 30 分钟，可以改成其他时长。保存前能看到今天的合计会增加到多少。

例如，听完 30 分钟英语课才想起没开计时器，直接补记「英语」即可。[查看补记示例](docs/manual.png)

补记不会暂停正在运行的计时器，也不会结算当前待记录的时间。统计页的「学习记录」里有「补记」标记，填错可以单独删除。

## 放在屏幕角落

按住胶囊上的时间拖动。悬停或点击可展开详情，直接暂停、保存、重置秒表，或打开主窗口。隐藏胶囊后计时继续，主窗口右下角的「悬浮窗」开关可以把它找回来。

默认静音，倒计时到点仍会显示确认窗口。点击扬声器可以打开提示音。主窗口跟随系统明暗模式，设置里可切换午夜蓝、云朵白、湖水蓝、薄荷绿和雾丁香五种胶囊颜色。

<details>
<summary><strong>Windows 运行环境、更新和退出</strong></summary>

Windows 版需要 .NET Framework 4.8 和 [Microsoft Edge WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。程序未做数字签名，Windows 可能提示发布者未知。可用 PowerShell 执行 `Get-FileHash .\FocusTimer.exe -Algorithm SHA256`，与[发布页](https://github.com/Camuconital/focus-timer/releases/latest)的 `SHA256SUMS.txt` 核对。

主窗口右上角的 × 会把程序收进系统托盘，点击托盘图标可恢复。倒计时到点时，后台的确认窗口会短暂置顶。更新前，在托盘菜单或设置里选择「退出 Focus Timer」，正在进行的计时会暂停。再打开新版程序即可沿用本机记录。

</details>

<details>
<summary><strong>网页置顶、提醒和后台运行</strong></summary>

网页与离线 HTML 默认使用页面内胶囊。支持 [Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture) 的浏览器可尝试「跨应用置顶」。请保留原标签页以接收到点提醒。浏览器休眠或限制后台运行时，提醒可能推迟。重新打开后，计时会按实际经过的时间校准。

</details>

<details>
<summary><strong>本机存储与备份</strong></summary>

应用不上传学习记录。Windows 版在 `%LOCALAPPDATA%\FocusTimer` 下保存运行文件、窗口位置和独立的 WebView2 配置。不同浏览器、网站地址、离线文件和桌面版的记录各自独立。

换设备或清理浏览器数据前，在「设置 → 学习记录」导出 JSON 备份。导入时只合并未见过的记录 ID。备份包含已确认的学习记录，当前计时进度、未保存时长和外观设置不会随备份迁移。日统计按确认保存时的本地日期归档，每周从周一开始。

</details>

## 获取源码

想读代码，可以[下载源码 ZIP](https://github.com/Camuconital/focus-timer/archive/refs/heads/main.zip)。想保留 Git 历史、跟进更新，可以克隆仓库。本地开发需要 Node.js 22.13+ 和 npm。

```sh
git clone https://github.com/Camuconital/focus-timer.git
cd focus-timer
npm ci --ignore-scripts
npm run dev
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 验证秒表归零和撤销、切换模式、旧数据升级、分段保存、跨日和去重 |
| `npm run build` | 类型检查，生成 `dist/` 静态站点与 `release/FocusTimer.html` 单文件网页 |
| `npm run preview` | 在本机预览构建好的网页 |
| `npm run windows` | 在 Windows 上构建网页、桌面程序和 SHA-256 校验文件，随后运行原生测试 |
| `npm run test:windows` | 单独验证已构建的原生计时逻辑和内嵌胶囊，不会打开应用 |

编译桌面版还需要 Windows PowerShell、.NET Framework 4.8 和 Visual Studio 2022 或更新的 Build Tools，安装 MSBuild 和 C# Roslyn 编译器。第一次构建会从 NuGet 下载固定版本的 WebView2 SDK 并校验包内容。使用 `release\FocusTimer.exe --test-profile` 可以在独立测试配置中试用。

React 与 TypeScript 负责交互和统计。[计时核心](src/engine.ts) 用开始时间和累计的有效毫秒数计算进度，界面刷新频率不影响结果。[Windows 外壳](desktop/) 使用 WPF 和 WebView2，原生置顶窗与主窗口共享同一份计时状态。提交到 `main` 后，[GitHub Actions](.github/workflows/build.yml) 会测试、构建并将网页部署至 GitHub Pages。正式下载包在 [Releases](https://github.com/Camuconital/focus-timer/releases) 单独发布。

欢迎[报告问题](https://github.com/Camuconital/focus-timer/issues/new)，请附上版本、操作步骤和你看到的结果。想参与开发，可以 Fork 后创建分支，运行测试，再提交 Pull Request。仓库目前未指定开源许可证。
