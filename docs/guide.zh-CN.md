**简体中文** · [English](../README.md) · [Windows 安装包](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Launcher-Setup.exe) · [Releases](https://github.com/joinwell52-AI/CodexMM/releases)

<p align="center"><img src="assets/codexmm-desktop-icon.png" alt="CodexMM 桌面快捷方式图标" width="96"></p>

# Codex多模型启动器 v0.2.4

**CodexMM Launcher** 是适用于 Windows 的独立多模型启动器。它打开你已经安装的 Codex 桌面版，在原生模型下拉框里加载 DeepSeek、豆包、Cursor Composer 和 Antigravity 模型。桌面快捷方式名为 **CodexMM**。

## v0.2.4 更新内容 · 2026 年 12 月 14 日

**[下载 v0.2.4 Windows x64 安装包](https://github.com/joinwell52-AI/CodexMM/releases/download/v0.2.4/CodexMM-Launcher-Setup.exe)** · [查看发布说明](https://github.com/joinwell52-AI/CodexMM/releases/tag/v0.2.4)

- **只配一家就能启动。** DeepSeek、豆包、Cursor Composer 和 Antigravity 均可独立使用。例如，只用 DeepSeek 时，填一个 API Key 即可，火山方舟的字段可以全部留空。
- **首次启动直接引导配置。** 新增中英文设置窗口，选哪家就只显示哪家的输入项。密钥默认隐藏，填好后点击「保存并启动」即可。
- **随时添加其他服务。** 从「开始菜单 → CodexMM → 模型设置」进入。已有可用配置时，启动器会跳过设置窗口。

**从旧版升级**时，请先退出 CodexMM，再运行安装包，沿用原安装目录即可保留 `.env` 和聊天记录。

### 上一版 · [v0.2.3](https://github.com/joinwell52-AI/CodexMM/releases/tag/v0.2.3)

DeepSeek 和豆包新聊天默认使用最高思考档。启动器取消了固定的 4,096 token 回复上限、10,000 token 工具输出默认限制和较短的请求超时设定，并支持更多 Codex 函数工具。实际容量仍受服务商和上下文窗口限制。

## 为什么做 CodexMM

在同一条 Codex 聊天里切换模型，可以沿用聊天记录和消息队列（Queue）。你可以在桌面面板继续发消息，也可以让微信桥投递到已登记的同一条聊天。Codex 负责排队，聊天里选中的模型负责回复。

选中的模型可以请求调用本地工具和这个 CodexMM 窗口已配置的 MCP 工具。Codex 按这条聊天的权限和审批设置执行调用。

## 安装和启动

1. 在 Windows x64 上安装官方 Codex 桌面版。下载并运行 `CodexMM-Launcher-Setup.exe`。
2. 打开 CodexMM，未配置时选择一家服务，按提示填写后点「保存并启动」。以后从「开始菜单 → CodexMM → 模型设置」添加服务。凭据保存在本机的明文文件 .env 中，请勿分享。
3. 在打开的 Codex 窗口里选择模型。以后双击桌面上的 **CodexMM** 即可启动。网关在后台运行，默认端口被占用时会自动选用空闲端口。

安装向导、开始菜单配置入口和启动提示支持简体中文及英语，随 Windows 语言显示。Codex 聊天界面使用 Codex 自己的语言设置。

## 四路模型

| 模型来源 | 配置 |
| --- | --- |
| DeepSeek | `DEEPSEEK_API_KEY`，用于获取模型列表和调用模型。 |
| 豆包（火山方舟） | `ARK_API_KEY` 用于推理，`ARK_ACCESS_KEY_ID` 和 `ARK_SECRET_ACCESS_KEY` 用于查询已开通的模型。 |
| Cursor Composer | 选填 `CURSOR_API_KEY`，首次使用时会从 npm 下载 Cursor SDK。 |
| Antigravity | 安装支持 ACP 的本机 Antigravity CLI，并使用有订阅的账号登录。CLI 不在默认位置时填写 `ANTIGRAVITY_CLI`。 |

只要有一家服务可用就能启动。模型列表根据各账号实际可用的模型生成。

## 思考强度和输出长度

DeepSeek 和豆包新聊天默认使用最高思考档，面板的 `xhigh` 对应上游的 `max`。需要降低延迟和费用时，可在面板调低。Cursor 和 Antigravity 由各自客户端管理思考。CodexMM 透传客户端明确指定的输出预算，其余情况下由服务商决定回复长度。长工具结果会占用上下文，需要缩短时可在 `.env` 中设置 `CODEXMM_TOOL_OUTPUT_TOKENS`。

## 本机配置和微信桥

默认安装路径为 `%LOCALAPPDATA%\Programs\CodexMM Launcher`。默认 Codex 和 CodexMM 可以并行运行。CodexMM 的聊天记录和窗口配置放在安装目录下的 `.picker-profile`，日志在 `logs/launcher.log`。在同一目录升级会保留 `.env` 和独立聊天数据。

[微信桥](https://github.com/joinwell52-AI/weixin-bridge) 是独立项目。需要从微信接续聊天时，按微信桥的说明将它连接到 CodexMM 窗口里的目标聊天，再在该聊天中选择模型。[详细使用说明](../多模型Codex使用说明.md)

## 从源码构建

在 Windows 上准备 Python 3.9 或更新版本、Pillow、Inno Setup 6.7，以及官方 Node.js `node-v24.24.0-win-x64.zip`。编译脚本校验 Node.js ZIP 的 SHA-256。Inno Setup 需要 `ISCC.exe` 和 `ChineseSimplified.isl`。

```powershell
python package-windows.py node-v24.24.0-win-x64.zip --iscc 'C:\Path\To\ISCC.exe' --zh-cn 'C:\Path\To\ChineseSimplified.isl'
```

安装包生成在 `dist/CodexMM-Launcher-Setup.exe`。

源码采用 [MIT 许可证](../LICENSE)。安装包中的 Node.js 附带其许可证。Cursor SDK 由 npm 按需下载，适用 Cursor 官方条款。CodexMM Launcher 是独立的社区项目。
