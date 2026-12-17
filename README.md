# 深圳联赛导播台

深圳联赛《无畏契约》Windows 导播工具。在同一个控制页预览和播出，支持赛事待机、地图开场、游戏实况和赞助商连播。可接入观战机上的 [ValorantHud](https://github.com/Mushao1010/valorant-hud) 发送端。

**[下载最新版 Windows x64 便携包](https://github.com/mqqqishere/shenzhen-league-director/releases/latest/download/SZLeagueDirector-Windows-x64.zip)**　·　[发布记录和校验文件](https://github.com/mqqqishere/shenzhen-league-director/releases)

## 导播员快速开始

1. 把整个 ZIP 解压到可写目录，双击 **启动深圳联赛导播台.exe**。保留导播服务小窗口，浏览器会打开控制台。右上角「新手教程」包含视频和图文。压缩包内也有离线操作手册。
2. 在「赛程与队徽」添加或修改两队、队徽和北京时间赛程，选「本场对阵」，取消模拟标记并保存。主页可切换比赛地图。倒计时到零后保持当前场次，换场时手动选择下一场并保存。
3. 按下表接入节目。用右侧预览检查画面，按「播出」送到左侧。比赛开场末尾会自动转入游戏实况。
4. 正式开播前试录，核对游戏声、开场音效、解说、观战比分和赞助商。观战机的视频信号与数据连接需要分别接入。

| 直播软件 | 接入方法 |
| --- | --- |
| 抖音直播伴侣 | 主页点「无边框输出」，选择游戏窗口或采集卡，检查预览后进入输出。添加一个窗口捕获，指定「深圳联赛 · 无边框节目」，铺满 1920×1080。 |
| OBS | 游戏捕获在下，浏览器源在上。在「接线设置 → OBS 浏览器源及备用窗口」复制节目地址，设置宽 1920、高 1080。直接在普通浏览器查看透明源时可能看到白底。 |

![无边框节目输入选择](web/tutorial/clean-setup.png)

无边框输出依赖 Microsoft Edge WebView2 Runtime 及 .NET Framework 4.6.2 或以上。按 Alt+Tab 切到节目窗口，再按 Ctrl+Shift+G 可以重新选择输入。直接从窗口或采集卡获取的是画面，游戏声与解说请在直播软件单独接入。

在导播台使用数字键 1–4 选择预览，Enter 播出，Esc 紧急回待机。服务重新启动后从待机开始。

## 赛徽转场

选择「赛徽转场」后，先出现由斜 S 和正 Z 交叠组成的完整赛徽。蓝红两道扫线向中间收拢，同时擦去两个字母，再向两侧扫出正立的 S 和 Z。扫到末笔时，两个字母带着左右两半画面直接拉开，露出下一场景。

比赛开场的最后 3.4 秒和手动转场使用同一套动画。第 2200 毫秒画面仍完全遮挡，此时切换底图并播放闷鼓。外部转场素材的切换点也设为 2200 毫秒。音量可在「接线设置」调节。

## 观战数据

观战端独立使用 ValorantHud v2.0.0beta8。启动计分板读取，进入手动连接并开始发送。导播台「接线设置」填写发送端显示的 WebSocket 地址。同机示例为 `ws://127.0.0.1:8765`，双机使用观战机在同一局域网的实际 IPv4 地址。检查导播台下方的接收状态、选手人数和观战比分。

选「原版选手卡＋顶部比分」可预览，按「播出」才会更新节目。观战端广播的 `round_bar.rows` 中，top 和 bottom 对应左、右队。准备阶段取得有效读数后，回合中没有比分字段的普通帧沿用最近读数。首次待读或中断时会让出游戏原生比分位置。队名、简称、队徽和本场来自导播台。观战端的识别软件需单独准备。

## 便携版升级

每次导播服务启动时，后台请求本仓库的 GitHub Releases 最新正式版，按主版本、次版本和修订号比较。检查不携带赛程、队徽、接线或观战数据。网络不可用时仍能离线导播。右上角可手动复查。

发现新版时点击右上角的「下载并安装」。下载器检查文件长度、SHA-256 和 ZIP 完整性，通过后显示「退出后安装」。收播后先关闭无边框节目，再退出导播服务小窗口。助手会重新校验 ZIP，将旧程序备份到「更新包」后自动安装，替换失败时尝试回滚。**导播台设置.json** 保持原样。下次启动即使用新版。可在退出前取消自动安装。仅关闭网页不会触发安装。源码模式、改名后的主程序、--no-browser 和自定义数据目录只支持下载。

首次从旧便携版或 v1.0.0 迁移，请收播后备份「导播台设置.json」，完整解压本页的 ZIP 到原目录。v1.1.0 起支持退出后自动安装。

## 源码运行与构建

使用 Windows x64、64 位 Python 3.13（含 Tcl/Tk），在仓库根目录执行以下 PowerShell 命令。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install websocket-client==1.9.2 PyInstaller==6.22.3
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe studio.py
```

默认本机服务只监听 `127.0.0.1:17826`。根路径为控制台，`/program` 为 OBS 透明源，`/program?window=1` 为备用浏览器合成页。可传入 `--no-browser`、`--port` 和 `--data-dir`。源码直接运行时，如需使用无边框输出，将构建包的「无边框输出」整个目录放到 studio.py 旁。

```powershell
.\.venv\Scripts\python.exe build.py
```

构建脚本使用 Windows 的 .NET Framework 64 位 C# 编译器，首次从 NuGet 下载并校验 WebView2 SDK。构建产物在 `dist/`。发布新版时更新 `updates.py` 中的 VERSION，建立对应的 `v主.次.修订` 正式 Release，上传同名的 `SZLeagueDirector-Windows-x64.zip` 和 `.zip.sha256`，供旧版识别。

## 来源与许可

程序源码按 GNU GPL v3 提供，见 [LICENSE.txt](LICENSE.txt) 和 [第三方许可](licenses)。`upstream/game_state.py` 来自 [Mushao1010/valorant-hud](https://github.com/Mushao1010/valorant-hud) 的 receiver/game_state.py，保留原数据模型与数值沿用逻辑。图像识别、标定和观战发送端由上游提供。

原版样式采用 [v1.2.0](https://github.com/Mushao1010/valorant-hud/releases/tag/v1.2.0) 的底图、图标、左右镜像、卡内坐标与死亡缩卡布局，使用浏览器 Canvas 绘制。参考提交为 `bf53d3290e0ccd1eaa7113cba6439c0b64a2e787`。顶部队伍比分为新增设计。原作 PySide6 过渡动画未移植。上游发行说明将游戏图标归属 Riot Games，卡片底图按 GPLv3 提供。

动画使用 Anime.js 和 Three.js。赛事及赞助商标识、游戏地图、游戏画面与标识归各自权利人所有。预览游戏视频仅用于待播演练。转场使用 [Versilian Community Sample Library](https://versilian-studios.com/vcsl/)（CC0）的单次闷音大鼓实录 bdrum_muted_mp_rr1，已裁短余音并调整电平。
