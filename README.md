# Focus Timer

**学习可以中途停下，已经花的时间也值得记下来。**

[打开网页版](https://camuconital.github.io/focus-timer/) · [下载 Windows 版](https://github.com/Camuconital/focus-timer/releases/latest/download/FocusTimer.exe) · [下载离线网页](https://github.com/Camuconital/focus-timer/releases/latest/download/FocusTimer.html) · [版本与校验值](https://github.com/Camuconital/focus-timer/releases/latest)

![Focus Timer 主窗口和悬浮胶囊示意图。数学计时已暂停，还剩 1 小时 30 分钟，本段可以单独保存。](docs/preview.svg)

我想要一个放在屏幕角落的小闹钟。学数学时能看一眼还剩多久，切去做科研时能把刚才那一段单独记下来。于是做了这个 Vibe Coding 小作品。

## 试试这两种用法

| 原来的计划 | 操作 | 结果 |
| --- | --- | --- |
| 学 3 小时数学，中途想休息 | 学了 90 分钟后点「记入今天」，确认科目和实际用时 | 今天的数学增加 90 分钟。还剩 90 分钟，休息回来点「继续」 |
| 学 3 小时，1 小时后想换任务 | 点「新计时」，把已用的 1 小时命名为「科研」，点「保存并新建」，再选 1 小时 | 科研记录保留，新一轮从 01:00:00 开始 |

每次只结算上次保存后新用的时间。中途忘记暂停，可以在保存时扣除休息时间。到点时胶囊显示「时间到」，Windows 后台的确认窗口会短暂置顶。确认保存后才加入统计。

## 日常操作

- **拖动和收起**　按住胶囊上的时间拖动。悬停或点击时间可展开详情，选择「打开 App」或「隐藏」。用主窗口右下角的「悬浮窗」开关随时找回它。隐藏期间计时继续。
- **计时和提醒**　默认是 3 小时、数学、静音。可选 25 分钟、45 分钟、1 小时、2 小时、3 小时，或自定义 1 秒至 99:59:59。点击扬声器可以开启到点提示音。
- **胶囊颜色**　点击齿轮，在午夜蓝、云朵白、湖水蓝、薄荷绿、雾丁香之间切换。主窗口跟随系统明暗模式。
- **回顾学习**　点击「今日已记」查看日、周、月合计和科目分布。展开「学习记录」可以核对或删除误记的条目。每周从周一开始，记录归到确认保存时的本地日期。

## 选择版本

**Windows 10 / 11 x64**　下载 `FocusTimer.exe` 后双击运行。独立的置顶胶囊可以盖在其他应用上。主窗口右上角的 × 会把它收进系统托盘。点击托盘图标或重新双击程序可打开主窗口。要彻底退出，在设置或托盘菜单中点「退出 Focus Timer」，正在进行的计时会暂停。

需要 .NET Framework 4.8 和 [Microsoft Edge WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。程序未做数字签名，Windows 可能提示发布者未知。发布页附有 `SHA256SUMS.txt`，可用 PowerShell 的 `Get-FileHash .\FocusTimer.exe -Algorithm SHA256` 核对下载内容。

**网页与离线 HTML**　在浏览器中使用页面内胶囊。支持 [Document Picture-in-Picture](https://developer.chrome.com/docs/web-platform/document-picture-in-picture) 的浏览器可以尝试「跨应用置顶」。请保留原标签页以接收到点提醒。浏览器休眠或限制后台运行时，提醒可能推迟。重新打开后，计时会按实际经过的时间校准。

## 数据保存在本机

无需注册。应用不上传学习记录。Windows 版在 `%LOCALAPPDATA%\FocusTimer` 下保存运行文件、窗口位置和独立的 WebView2 配置。网页数据存入当前浏览器的本地存储。不同浏览器、网站地址、离线文件和桌面版的记录各自独立。

换设备或清理浏览器数据前，在「设置 → 学习记录」导出 JSON 备份。导入时只合并未见过的记录 ID。备份只包含已确认的学习记录，当前倒计时、未保存时长和外观设置不会随备份迁移。

## 本地开发

使用 Node.js 22.13+ 和 npm。

```sh
git clone https://github.com/Camuconital/focus-timer.git
cd focus-timer
npm ci --ignore-scripts
npm run dev
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 用模拟时间覆盖分段保存、暂停、跨日、去重和恢复等场景 |
| `npm run build` | 类型检查，生成 `dist/` 静态站点与 `release/FocusTimer.html` 单文件网页 |
| `npm run preview` | 在本机预览构建好的网页 |
| `npm run windows` | 在 Windows 上构建网页、桌面程序和 SHA-256 校验文件 |

编译桌面版还需要 Windows PowerShell、.NET Framework 4.8 和 Visual Studio 2022 或更新的 Build Tools，安装 MSBuild 和 C# Roslyn 编译器。第一次构建会从 NuGet 下载固定版本的 WebView2 SDK 并校验包内容。使用 `release\FocusTimer.exe --test-profile` 可以在独立测试配置中试用。

React 与 TypeScript 负责交互和统计。[计时核心](src/engine.ts) 用开始时间和累计的有效毫秒数计算进度，界面刷新频率不影响结果。[Windows 外壳](desktop/) 使用 WPF 和 WebView2，原生置顶窗与主窗口共享同一份计时状态。提交到 `main` 后，[GitHub Actions](.github/workflows/build.yml) 会测试、构建并将网页部署至 GitHub Pages。正式下载包在 [Releases](https://github.com/Camuconital/focus-timer/releases) 单独发布。

详细行为和验收场景见[交互说明](docs/interaction.md)。
