# 在 Windows 使用 Codex多模型启动器

## 首次启动

1. 先安装官方 Codex 桌面版，再运行 `CodexMM-Launcher-Setup.exe`。安装包附带 [Node.js 24.24.0](https://nodejs.org/en/blog/release/v24.24.0)，默认安装在 `%LOCALAPPDATA%\Programs\CodexMM Launcher`，为当前 Windows 用户创建桌面和开始菜单快捷方式。使用便携 ZIP 时，完整解压后从目录里的 `Start-CodexMM.cmd` 启动。
2. 安装版点击「配置模型」，填写凭据后点「保存」。回到启动说明页后，点击「进入 Codex」启动。从开始菜单单独打开「CodexMM → 模型设置」时，保存后直接关闭设置窗口。便携版需直接编辑 .env。凭据在本机明文保存，请勿分享。
3. 启动器会查询模型并打开独立 Codex 的新聊天入口。新建的独立配置使用无需管理员权限的 Windows 沙盒。安装版从快捷方式启动后会在后台运行本地网关，日志保存在安装目录的 `logs/launcher.log`。在原生聊天输入框旁选模型即可使用。

以后直接修改 `.env`。保存后退出独立 Codex 及它的启动器，再双击快捷方式。安装包里的凭据模板留空，升级时保留已填写的 `.env`。

独立窗口的首次设置、聊天和配置会保存在安装或解压目录的 `.picker-profile`。再次从同一目录启动时，仍可从侧边栏打开已有聊天。网关优先复用已经保存的端口，首次默认 `127.0.0.1:50529`，如已占用会自动选择空闲端口。终端会显示实际端口。需要手动指定时，可以在启动终端设置 `CODEX_PICKER_PORT`。

| 凭据 | `.env` 字段 |
| --- | --- |
| DeepSeek 查询模型和聊天 | `DEEPSEEK_API_KEY` |
| 火山方舟查询可见版本和聊天 | `ARK_API_KEY` |
| 火山引擎查询账号开通状态 | `ARK_ACCESS_KEY_ID`、`ARK_SECRET_ACCESS_KEY` |

DeepSeek 使用 API Key 查询模型目录。豆包同时用推理 Key 查询可见版本，并用同一个火山账号的 AK/SK 查询已开通的基础模型。下拉框显示两者匹配且支持文本对话的版本，同一个型号只列一个版本。开通查询失败时，启动器会在终端说明原因。参考 [DeepSeek 模型目录](https://api-docs.deepseek.com/api/list-models/) 和 [方舟开通状态接口](https://docs.volcengine.com/docs/ark/list-model-activations-api?lang=zh)。

### Cursor Composer 和 Antigravity

- 在 `.env` 填写 `CURSOR_API_KEY` 后，安装版首次启用会从 npm 下载 `@cursor/sdk@1.5.6`。使用便携 ZIP 时，可在启动器目录手动安装该 SDK。启动时用该 Key 查询 Cursor 模型目录，下拉框列出返回的 Composer 型号。
- Antigravity 需要本机安装并登录 Antigravity CLI。启动器默认查找 `%USERPROFILE%\.gemini\bin\agy.exe`，其他安装路径可在 `.env` 填写 `ANTIGRAVITY_CLI`。启动时通过 ACP 查询当前账号返回的模型，发送时选中对应型号。参考 [Antigravity ACP 文档](https://antigravity.google/docs/ide/extensions/acp/)。
- 这两个入口支持 Codex 面板文字、图片和 Queue。本地文件通过 Codex 的文件引用交给模型，由 Codex 工具读取。模型请求的本地工具和 MCP 调用由 Codex 执行，使用当前聊天的沙箱和审批设置。微信桥投递的本机附件同样通过 Codex 工具读取。

`DEEPSEEK_MODEL_ID` 和 `ARK_MODEL_ID` 用于在查询结果中优先选择对应型号。`.env.example` 已填入官方地址和优先型号。

## 使用 Codex 的本地工具

在独立窗口打开项目目录，选择 DeepSeek 或豆包，再说明要检查或修改的文件。加载器会转发原生 Codex 的本地命令和 `apply_patch` 调用。Codex 在本机执行，并把文件内容或命令输出作为模型下一轮的上下文。默认允许在打开的工作区内写入，额外权限由 Codex 的审批流程控制。

普通文字聊天和模型支持的图片附件也可以使用。

## 连接微信桥 MCP

先安装微信桥 MCP。在独立 Codex 窗口打开**设置 → 插件 → MCPs → Add**，添加 STDIO 服务器。启动命令填写 Node.js 的绝对路径，参数填写已安装的 `weixin-bridge-mcp` 包内 `core/server.mjs` 的绝对路径。保存后重启独立窗口。配置保存在本目录的 `.picker-profile/codex/config.toml`。已有通道可沿用微信桥自己的端口和授权配置。[微信桥安装说明](https://github.com/joinwell52-AI/weixin-bridge#快速安装与连接)

选择 DeepSeek 或豆包后，可以先说「用微信桥查询通道状态」。新账号完成扫码绑定后，可以通过微信桥工具按需收发。实际收发需要在线微信绑定和对应操作授权。MCP 工具结果会作为当前选中模型的上下文。
