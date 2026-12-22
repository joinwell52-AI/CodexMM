**简体中文** · [English](../README.md) · [Windows 安装包](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Launcher-Setup.exe) · [Releases](https://github.com/joinwell52-AI/CodexMM/releases)

<p align="center"><img src="assets/codexmm-desktop-icon.png" alt="CodexMM 桌面快捷方式图标" width="96"></p>

# Codex多模型启动器 v0.3.12

https://github.com/user-attachments/assets/b3913582-5062-44c7-9b81-d384992917d1

**《新同事》** · 20 秒 · 普通话对白，中英双语字幕 · [下载 MP4](https://joinwell52-ai.github.io/CodexMM/video/new-colleague-bilingual.mp4?v=cinema)

**CodexMM 把第三方模型和本地模型接入 Codex，让它们用上 Codex 智能体框架的能力。** 你在原生聊天面板里选择模型，由 Codex 管理消息队列、调度定时任务，并执行当前模型可用的工具。

**CodexMM Launcher** 是适用于 Windows、macOS 和 Linux 的独立多模型启动器。它打开你已经安装的 Codex 桌面版，在原生模型下拉框里加载千问、自定义兼容模型、DeepSeek、豆包、Cursor Composer、Antigravity 和 LM Studio 本地模型。桌面快捷方式名为 **CodexMM**。

## 为什么做 CodexMM

**让第三方模型用上 Codex 的智能体工作环境。** 模型负责规划任务，Codex 负责管理对话、安排消息队列、定时触发任务，并按当前聊天的权限和审批设置执行工具调用。

- **切换模型，接着聊。** 在同一条聊天里保留历史记录，通过原生消息队列（Queue）追加要求，也可以让微信桥把消息投递到已登记的聊天。
- **处理本地文件，调用外部服务。** 支持工具调用的模型可以运行命令、处理下载的表格，也可以调用在 CodexMM 独立配置中启用的 MCP 工具。LM Studio 的「纯聊天」模式不加载工具。

**[打开图文实测｜第三方模型接入 Codex 后，能用上哪些能力？](https://joinwell52-ai.github.io/CodexMM/)** 看启动界面、模型选择、运营报表核验，以及从定时采集到审稿发表的完整流程。

## v0.3.12 更新内容

**修复长对话发送失败。** 输入超过 16 MiB 时，CodexMM 会在首次上传前尝试精简旧记录。DeepSeek 对大请求返回非 JSON 的 HTTP 550 时，也会尝试缩小历史后重试。本轮内容和本地聊天记录保留，模型可能看不到部分早期细节。[问题 #1](https://github.com/joinwell52-AI/CodexMM/issues/1)

### 千问与自定义模型（v0.3.11）

- **[千问](#千问)** 已接入原生模型菜单。可用时，千问列表优先显示 Qwen3.6-Plus。
- **[自定义服务](#自定义服务)** 支持测试后添加新模型。只要接口兼容，接入新服务就不必等启动器发版。

### Windows 配置缓存（v0.3.10）

- **Windows 启动页新增「启用配置缓存」，默认勾选。** 首次请在能连接 OpenAI 配置服务的网络下启动，确认界面显示中文后，从「文件 → 退出」完整退出。下次启动时，桌面端可复用缓存。本机已验证关代理并重启电脑后可以显示中文。缓存失效或客户端更新后可能需要重新联网。
- **隐私说明。** 这个选项同时开启 CodexMM 独立配置中的 OpenAI 使用统计，可能发送设备和使用信息。取消勾选并重新启动可关闭统计，中文配置缓存也可能随之停用。正式 Codex 的设置不变。

## 启动提示

- **减少弹窗。** 启动器已移除语言联网预检。部分模型服务不可用时，原因写入 `logs/launcher.log`。如仍显示英文，先保存工作，再联网点击「重启并重试中文」。该操作只重启当前安装的 CodexMM。macOS 和 Linux 仍为预览版，沿用原配置方式。
- **LM Studio 按需启动。** 当本地端口拒绝连接且有其他模型可用时，启动器会跳过 LM Studio 并记录日志，不再弹出警告。要用本地模型，请先开启 Local Server，再重新打开 CodexMM。

### LM Studio

**本地小模型也能直接在 Codex 面板聊天。** 每个已加载的本地聊天模型有两个选项。

- **纯聊天**保留当前对话中的用户消息和助手回复，跳过工具说明、工具结果、开发者指令和交接摘录。适合日常问答，不会调用 MCP 或执行命令。
- **工具**保留 Codex 和 MCP 工具。需要模型支持工具调用，并留出足够的上下文空间。

1. 在 LM Studio 加载聊天模型，开启 Local Server，记下 **Reachable at** 的地址。只列出已加载的聊天模型，排除向量模型。
2. Windows 打开「模型设置 → LM Studio」，填写该地址。未启用认证时留空 API Token，启用后只填令牌原文。点击「保存」检查模型列表，再点「进入 Codex」。
3. macOS、Linux 或使用高级设置时，在 CodexMM 的 `.env` 中加入以下两行。端口按实际情况修改，仅支持本机回环地址。

```dotenv
LMSTUDIO_BASE_URL=http://127.0.0.1:18999/v1
LMSTUDIO_API_KEY=
```

更换模型或修改配置后，从独立窗口的「文件 → 退出」完全退出 CodexMM，再启动。切回云端模型时，当前聊天历史可能发给所选服务。敏感内容请保留在单独的本地聊天中。

**Windows 实测**　在同一台电脑上发送“你好”，原请求携带 51 个工具定义，共 15,946 个输入 token。纯聊天转发了 0 个工具定义，输入降到 13 个 token。实际速度取决于模型、硬件和排队情况。

## v0.3.6 功能回顾

### 四路模型自动交接

**在原聊天中切换模型，直接问下一步该做什么。** 例如，让 DeepSeek 排查故障，再切到豆包，要求它按刚才的方案修复。交接默认开启，无需手动导出或额外请求模型总结。已保存的交接记录在重启后仍可使用。

在同一聊天中切换 DeepSeek、豆包、Cursor 或 Antigravity 时，CodexMM 会传递任务目标、约束、进度、近期对话摘录和部分工具执行状态。每条聊天按 Codex 的线程 ID 独立保存。没有可用 ID 或标识冲突时，本次请求不使用本地交接记录。即使共用窗口或项目，新聊天也不会继承其他聊天的记录。摘录可能遗漏细节。

记录以明文保存在 `.picker-profile/handoffs-v1`。摘录可能包含敏感内容，交接时会发给所选模型服务。可在启动器的 `.env` 中设置 `CODEXMM_HANDOFF=0` 并重启，关闭读写。删除 Codex 聊天不会自动清除此目录。若要清空全部交接记录，退出 CodexMM 后只删除 `handoffs-v1` 文件夹即可。

### 长对话和模型服务报错

修复豆包先报图片错误、去图后又拒绝大量文字记录时没有继续精简的问题。现在会从原始消息重新构建更小的请求，并可携带交接摘录。识别到 Antigravity 额度用尽的提示时，不再用它覆盖任务进度。

**连续两次参数报错后自动精简重试。** 如果首次兼容重试仍带有历史图片，或把旧工具结果转成了文字，服务又返回笼统的输入错误，启动器会尝试从原始消息重新生成更小的请求。启动日志新增 `inputBytes`，记录被拒绝的输入占用多少字节。

**在原聊天里继续长对话。** 如果 DeepSeek 或豆包因上下文过长拒绝请求，启动器会先尝试省去旧工具记录和历史图片，必要时再省去更早的对话轮次。只调整发给模型的请求，本地聊天记录保持不变。模型可能看不到部分早期细节，本轮内容仍需符合模型的上下文上限。

图片报错会核对请求中是否真的有图片，并区分历史图片、本轮上传和工具返回的图片。重试时可用占位符替代历史图片，保留本轮附件。上述兼容处理每次请求最多重试两次。

升级后，在启动页确认 **v0.3.12**，打开之前报错的聊天，发一句简短的追问。Windows 还可以在「模型设置」标题栏和启动日志中查看版本号。

### Windows 覆盖升级

**Windows 覆盖升级前会检查正在运行的 CodexMM。** 请先保存工作，直接在原安装目录运行新版安装包。安装程序会在替换文件前询问是否关闭该目录的旧实例。如果进程仍在运行，强制结束前会再次确认。强制结束可能丢失未保存的工作。

取消关闭或文件仍被占用时，升级会暂停。请完全退出旧实例后重试，遇到文件替换报错不要选择「跳过」。静默升级遇到占用会停止，不会强制结束进程。升级保留密钥、配置和聊天记录，无需先卸载或另下清理工具。


## 三个平台，一个版本号

先安装官方桌面应用，再选择与电脑匹配的 CodexMM 安装包。启动器不包含官方应用或任何账号凭据。

| 系统 | 下载 | 安装 |
| --- | --- | --- |
| Windows x64 | [安装包](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Launcher-Setup.exe) | 运行安装包，双击桌面上的 CodexMM。 |
| macOS · Apple 芯片（预览） | [DMG](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-macOS-arm64.dmg) | 打开磁盘映像，将 CodexMM 拖到「应用程序」。仅有本地签名，未经 Apple 公证，系统可能阻止打开。 |
| Ubuntu / Debian x64（预览） | [DEB](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Linux-amd64.deb) | 在下载目录运行 `sudo apt install ./CodexMM-Linux-amd64.deb`。 |
| Fedora x64（预览） | [RPM](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Linux-x86_64.rpm) | 在下载目录运行 `sudo dnf install ./CodexMM-Linux-x86_64.rpm`。 |

**macOS 和 Linux 首次使用**，从应用程序菜单打开 CodexMM，选「配置」，在文本编辑器中填写下列任意一路，保存后重新打开，选「启动」。启动时会查询模型目录。预览版没有 Windows 的图形化密钥录入和保存前校验。原生下拉框、真实聊天、Queue 和 MCP 仍需在新平台登录后验证。

- 千问填 `QWEN_API_KEY`。其他兼容接口见[自定义服务](#自定义服务)。
- DeepSeek 填 `DEEPSEEK_API_KEY`。豆包填 `ARK_API_KEY`、`ARK_ACCESS_KEY_ID` 和 `ARK_SECRET_ACCESS_KEY`。
- Cursor 填 `CURSOR_API_KEY`，首次使用联网安装配套 SDK。Antigravity 使用本机已登录的 `agy`，未检测到时可填 `ANTIGRAVITY_CLI` 的绝对路径。
- macOS 数据目录是 `~/Library/Application Support/CodexMM`，Linux 是 `~/.local/share/codexmm`。其中的 `.env` 含明文密钥，请勿分享。找不到官方应用时，在其中设置 `CODEXMM_DESKTOP` 为可执行文件绝对路径。日志位于同目录的 `launcher.log`。
- 卸载时将 Mac 应用移到废纸篓，或运行 `sudo apt remove codexmm` / `sudo dnf remove codexmm`。这会保留个人数据。

[查看 v0.3.12 发布说明](https://github.com/joinwell52-AI/CodexMM/releases/tag/v0.3.12)

## Windows 卸载与故障排除

- **修复彻底卸载残留。** 选择删除个人数据后，卸载程序会分别清除并核对 `.env` 和 `.picker-profile`，支持超过 260 个字符的深层路径。如果有文件被占用，关闭占用它的程序后点击「重试」。静默卸载仍保留个人数据。
- **CodexMM-Launcher-Setup.exe** 用于安装或升级。卸载时会检查本安装目录的进程，先请求正常退出，强制结束前会再次确认。
- [独立清理工具](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Cleanup.exe) 用于旧版卸载后的残留清理。把工具下载到原安装目录以外，运行后选择残留的 CodexMM 文件夹，无需重装。如果仍在 Windows「已安装的应用」中，请先正常卸载。
- **询问是否永久删除个人数据时，选「否」保留密钥、配置和聊天记录。** 选「是」将永久删除这些数据。

## Windows 启动与配置

- **新增启动说明页。** 内置服务和自定义服务分别显示配置状态，可直接进入各自的设置。自动检测到 Antigravity CLI 时会显示路径，无需重复输入。
- **先检查，再保存。** 可连续填写多家服务。内置服务检查模型目录。自定义服务会发送测试消息和模拟工具请求，可能产生费用。聊天检查失败时保留原配置。
- **保存和启动分开。** 保存后不会自动打开 Codex，准备好再点「进入 Codex」。如果后台仍在运行旧网关，请完全退出 CodexMM 后再打开，刷新模型列表。

**从旧版升级**时，请先退出 CodexMM，再运行安装包，沿用原安装目录即可保留 `.env` 和聊天记录。

![旧版启动页示例，当前版本另有 LM Studio 入口](assets/setup-welcome-zh-CN.png)

## 安装和启动

1. 在 Windows x64 上安装官方 Codex 桌面版。下载并运行 `CodexMM-Launcher-Setup.exe`。
2. 在启动说明页点击对应服务旁的「配置」，填写后点「保存」。检查通过后点「进入 Codex」。从开始菜单单独打开「CodexMM → 模型设置」时，保存后关闭设置窗口。请妥善保管本机明文凭据文件 `.env`。
3. 在打开的 Codex 窗口里选择模型。以后双击桌面上的 **CodexMM** 即可启动。网关在后台运行，默认端口被占用时会自动选用空闲端口。

安装向导、开始菜单配置入口和启动提示支持简体中文及英语，随 Windows 语言显示。Codex 聊天界面使用 Codex 自己的语言设置。

<a id="五路模型配置"></a>

## 模型服务配置

[千问](#千问) · [自定义服务](#自定义服务) · [DeepSeek](#deepseek) · [豆包](#豆包) · [Cursor Composer](#cursor-composer) · [Antigravity](#antigravity) · [LM Studio](#lm-studio)

**任选一家即可启动。** 可以在下拉框切换服务，连续填写后统一保存。点击聊天输入框旁的模型名即可切换型号。勾选「下次直接启动」后，可从「开始菜单 → CodexMM → 启动说明」恢复说明页。

### 千问

1. 准备阿里云百炼北京地域的 API Key。内置千问使用[百炼 Responses 接口](https://help.aliyun.com/zh/model-studio/compatibility-with-openai-responses-api)，地址为 `https://dashscope.aliyuncs.com/compatible-mode/v1`。
2. Windows 打开「模型设置 → 千问 · Qwen」，粘贴密钥并保存。macOS 和 Linux 在启动器的「配置」里填写 `QWEN_API_KEY`。
3. 重新打开 CodexMM，点击聊天框旁的模型名，选择 **Qwen · qwen3.6-plus**。启动器会从平台目录筛选适配的聊天型号。实际调用还需账号有相应权限。

### 自定义服务

Windows 打开「模型设置 → 自定义服务」，填写可信的接口地址、模型 ID 和对应密钥，点击「测试并保存」。改地址会清空密钥输入框。macOS 和 Linux 点「配置」，在 `.env` 中按下面的格式填写，替换示例值后重新启动。

```dotenv
CUSTOM_BASE_URL=https://example.com/v1
CUSTOM_MODEL_ID=model-a,model-b
CUSTOM_API_KEY=
```

- 模型 ID 按服务商提供的原文填写，多个型号用英文逗号分隔。仅免认证服务可留空密钥。要保留原服务再添加另一家，可在配置文件里另写一组，把三个字段的前缀都改为 `CUSTOM_2_`，后续依次编号。
- 远程地址使用 HTTPS，本机回环地址也支持 HTTP。填写基础地址时先试 Responses，部分不兼容响应会触发 Chat Completions 重试。可直接填以 `/responses` 或 `/chat/completions` 结尾的完整地址指定接口。后者会在生成完毕后一次显示回复。
- 测试使用临时文本和模拟函数，不读取历史聊天或调用真实工具，可能产生 API 费用。能读回模拟结果的型号标为「工具」，仅文本通过的标为「纯聊天」。自定义接口目前接收文本。正式使用时，所选服务会收到对话上下文及相关工具结果。
- Windows 图形界面要求同组型号全部通过聊天测试才保存。直接编辑配置文件时，启动器会在启动时测试，仅加载通过的型号。成功结果缓存在本机，配置不变时复用。完全退出再打开 CodexMM 即可刷新菜单。

### DeepSeek

1. 在 [DeepSeek 开放平台](https://platform.deepseek.com/api_keys) 创建密钥。
2. 选择 **DeepSeek**，把密钥粘贴到 **API Key**（`DEEPSEEK_API_KEY`）。启动器用它获取模型列表和调用模型。只用 DeepSeek 时，填这一项就够了。

![DeepSeek 配置窗口，只需填写 API Key](assets/setup-deepseek-zh-CN.png)

### 豆包

选择「豆包（火山方舟）」。先在火山方舟开通需要的模型，再按顺序填写以下三项。

| 界面字段 | 从哪里获取、有什么用 |
| --- | --- |
| API Key | 在[火山方舟创建 API Key](https://docs.volcengine.com/docs/ark/api-key?lang=zh)，用于调用模型（`ARK_API_KEY`）。 |
| Access Key ID | 在[火山引擎访问密钥管理](https://docs.volcengine.com/docs/iam/api-access-key-management?lang=zh)获取有权查询已开通模型的访问密钥，填写其中的 ID（`ARK_ACCESS_KEY_ID`）。 |
| Secret Access Key | 填写与上一项配对的密钥（`ARK_SECRET_ACCESS_KEY`）。启动器用这对密钥调用 `ListModelActivations`，筛选账号已开通的模型。 |

![豆包配置窗口，依次填写 API Key、Access Key ID 和 Secret Access Key](assets/setup-doubao-zh-CN.png)

### Cursor Composer

1. 从 [Cursor 控制台](https://cursor.com/dashboard?tab=cloud-agents) 获取 Cursor API Key。选择 **Cursor Composer**，将密钥粘贴到 **API Key**（`CURSOR_API_KEY`）。
2. Windows 安装版首次使用时会从 npm 自动下载 Cursor SDK。请保持联网，安装可能需要几分钟。下拉框会列出该账号返回的 Composer 型号。

![Cursor Composer 配置窗口，包含 API Key 输入框和首次安装 SDK 提示](assets/setup-cursor-zh-CN.png)

### Antigravity

1. 安装支持 ACP 的 [Antigravity CLI](https://antigravity.google/docs/getting-started/)，用订阅账号登录。通过这条线路使用 Gemini 时，无需填写 Gemini API Key。
2. **CodexMM 启动时会自动检测默认路径**（`%USERPROFILE%\.gemini\bin\agy.exe`）。按默认路径安装并登录后，无需填写路径。只有安装在其他位置时，才需要在「模型设置」里选择 **Antigravity**，填写包含 `agy.exe` 文件名的完整路径（`ANTIGRAVITY_CLI`）。

![Antigravity 配置窗口，默认安装位置可留空](assets/setup-antigravity-zh-CN.png)

## 思考强度和输出长度

DeepSeek 和豆包新聊天默认使用最高思考档，面板的 `xhigh` 对应上游的 `max`。需要降低延迟和费用时，可在面板调低。Cursor 和 Antigravity 由各自客户端管理思考。CodexMM 透传客户端明确指定的输出预算，其余情况下由服务商决定回复长度。长工具结果会占用上下文，需要缩短时可在 `.env` 中设置 `CODEXMM_TOOL_OUTPUT_TOKENS`。

## 本机配置和微信桥

默认安装路径为 `%LOCALAPPDATA%\Programs\CodexMM Launcher`。默认 Codex 和 CodexMM 可以并行运行。CodexMM 的聊天记录和窗口配置放在安装目录下的 `.picker-profile`，日志在 `logs/launcher.log`。在同一目录升级会保留 `.env` 和独立聊天数据。

[微信桥](https://github.com/joinwell52-AI/weixin-bridge) 是独立项目。需要从微信接续聊天时，按微信桥的说明将它连接到 CodexMM 窗口里的目标聊天，再在该聊天中选择模型。[详细使用说明](../多模型Codex使用说明.md)

## 从源码构建

在 Apple 芯片的 Mac 或 Linux x64 目标机运行 `python3 installer/package-unix.py`。macOS 需要命令行开发工具，Linux 需要 `rpm` 和 `dpkg` 打包工具。脚本会校验 Node.js 压缩包，并把成品放在 `dist/`。

[发布流程](../.github/workflows/packages.yml) 会在推送版本标签时同时构建三个平台。全部安装检查通过且五个下载文件齐全后，才会生成 GitHub 发布草稿。

在 Windows 上准备 Python 3.9 或更新版本、Pillow、Inno Setup 6.7，以及官方 Node.js `node-v24.24.0-win-x64.zip`。编译脚本校验 Node.js ZIP 的 SHA-256。Inno Setup 需要 `ISCC.exe` 和 `ChineseSimplified.isl`。

```powershell
python package-windows.py node-v24.24.0-win-x64.zip --iscc 'C:\Path\To\ISCC.exe' --zh-cn 'C:\Path\To\ChineseSimplified.isl'
```

安装包生成在 `dist/CodexMM-Launcher-Setup.exe`。

源码采用 [MIT 许可证](../LICENSE)。安装包中的 Node.js 附带其许可证。Cursor SDK 由 npm 按需下载，适用 Cursor 官方条款。CodexMM Launcher 是独立的社区项目。
