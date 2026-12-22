**English** · [简体中文](docs/guide.zh-CN.md) · [Windows installer](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Launcher-Setup.exe) · [Releases](https://github.com/joinwell52-AI/CodexMM/releases)

<p align="center"><img src="docs/assets/codexmm-desktop-icon.png" alt="CodexMM desktop shortcut icon" width="96"></p>

# CodexMM Launcher v0.3.12

https://github.com/user-attachments/assets/b3913582-5062-44c7-9b81-d384992917d1

**The New Colleague** · 20 seconds · Mandarin dialogue with Chinese and English subtitles · [Download MP4](https://joinwell52-ai.github.io/CodexMM/video/new-colleague-bilingual.mp4?v=cinema)

**CodexMM brings third-party and local models into Codex so they can use its agent framework.** Choose a model in the native chat panel and use Codex to queue work, schedule tasks and run the tools available to that model.

The launcher opens the official Codex desktop app with a separate local profile. It supports Qwen, custom OpenAI-compatible APIs, DeepSeek, Doubao, Cursor Composer, Antigravity and local models via LM Studio. The Windows shortcut is named **CodexMM**.

<p align="center"><a href="https://joinwell52-ai.github.io/CodexMM/"><img src="docs/assets/report-native-model-menu.png" width="600" alt="Choose DeepSeek in the Codex model picker"></a></p>

## Why CodexMM

**Use third-party models in the Codex agent environment.** The model plans the work. Codex manages the chat, queues follow-ups, schedules tasks and runs tools under the chat's permissions and approval settings.

- **Continue in the same chat.** Switch models without starting over. Send a follow-up through the native Queue or use Weixin Bridge to deliver it to the registered chat.
- **Work with local files and services.** A tool-capable model can run commands, process downloaded spreadsheets and call MCP tools configured in the CodexMM profile. LM Studio's Chat only mode omits tools.

**[Read the illustrated CodexMM field report](https://joinwell52-ai.github.io/CodexMM/en.html)** · See the launcher, the native model picker and two real workflows on Windows. [中文图文实测](https://joinwell52-ai.github.io/CodexMM/)

## What's new in v0.3.12

**Long chats with DeepSeek and Doubao.** For inputs over 16 MiB, CodexMM tries to reduce older history before the first upload. A large request rejected with a non-JSON HTTP 550 can now retry with less history. The current turn and local chat stay intact, though the model may miss older details. [Issue #1](https://github.com/joinwell52-AI/CodexMM/issues/1)

### Qwen and custom models (v0.3.11)

- **[Qwen](#qwen)** joins the native picker. Qwen3.6-Plus appears first in the Qwen list when available.
- **[Custom API](#custom-api)** tests models before adding them. Add compatible providers without waiting for a launcher update.

### Windows configuration cache (v0.3.10)

- **Windows now offers Enable configuration cache, checked by default.** On first use, connect to the OpenAI configuration service. Once the interface appears in Chinese, choose File → Exit. The desktop can reuse the cached settings on later starts. We verified Chinese after a Windows reboot with the proxy off on one PC. Expired settings or a desktop update may require reconnecting.
- **Privacy.** This option also enables OpenAI usage analytics in the separate CodexMM profile and may send device and usage information. Uncheck it and restart to turn analytics off. This may also disable configuration caching. Your regular Codex settings stay unchanged.

## Startup tips

- **Fewer interruptions.** The launcher no longer runs a language connectivity check. If only some providers fail, check `logs/launcher.log`. If the interface stays in English, save your work, reconnect and choose **重启并重试中文** to restart only this CodexMM instance. The macOS and Linux previews retain their existing configuration flow.
- **Optional LM Studio server.** If the local port refuses a connection and other models are available, the launcher skips LM Studio and logs the reason without a pop-up. Start Local Server and reopen CodexMM to load local models.

### LM Studio

**Chat with a local model in the native Codex panel.** Each loaded LM Studio chat model has two entries.

- **Chat only** keeps the conversation while omitting tool definitions, tool results, developer instructions and handoff notes. It cannot run commands or call MCP tools.
- **Tools** enables Codex and MCP tools for models that support them. Allow enough context for tool definitions and results.

1. Load a chat model in LM Studio, start Local Server and copy the **Reachable at** address. Discovery skips unloaded models and embeddings.
2. On Windows, open **Model settings → LM Studio** and paste the address. Leave API Token blank unless authentication is enabled. Enter the raw token without a Bearer prefix. Choose **Save** to verify discovery, then **Open Codex**.
3. On macOS and Linux, or for manual setup, add these lines to the CodexMM `.env`. Replace the example port with your own. Only loopback addresses are supported.

```dotenv
LMSTUDIO_BASE_URL=http://127.0.0.1:18999/v1
LMSTUDIO_API_KEY=
```

After changing settings or loaded models, fully quit the separate CodexMM window via **File → Quit** and reopen it. Switching to a cloud provider may send conversation history to that service. Keep sensitive local work in a separate chat.

**Windows test.** A greeting (“你好”) originally sent 51 tool definitions and used 15,946 input tokens. Chat only sent zero tool definitions and used 13 input tokens. Latency varies with hardware, model and queue depth.

## Features introduced in v0.3.6

### Automatic handoff between models

**Switch models in the same chat and ask what to do next.** For example, have DeepSeek review a bug, switch to Doubao and ask it to implement the proposed fix. Handoff is enabled by default. No manual export or separate summary request is needed. Completed notes survive a launcher restart.

When switching between DeepSeek, Doubao, Cursor and Antigravity in the same chat, CodexMM can carry forward task excerpts, constraints, progress, recent messages and selected tool status. It uses the Codex thread ID, never a shared project or window name. Missing or conflicting thread IDs disable stored handoff for that request. Start a new chat for an independent task. The notes are selective and may be incomplete.

Notes are plaintext under `.picker-profile/handoffs-v1`. Excerpts may contain sensitive information and can be sent to the provider you select. Set `CODEXMM_HANDOFF=0` in the launcher’s `.env` and restart to disable reading and writing. Deleting a chat in Codex does not automatically erase these files. To clear all handoff notes, exit CodexMM and remove only the `handoffs-v1` folder.

### Long chats and provider errors

If Doubao still rejects a long chat after earlier images are removed, CodexMM can rebuild a smaller request from the original records and include the handoff notes. Recognized Antigravity quota notices do not replace task progress.

**Recovery after repeated input errors.** If a service rejects the original request and the first compatibility retry, CodexMM can rebuild a smaller request from the original messages. This also covers generic input errors when the first retry retained earlier images or converted tool results to text. The launcher log now includes the size of the rejected input in bytes (`inputBytes`).

**Retry a long chat in the same window.** If DeepSeek or Doubao rejects a request for length, CodexMM first tries omitting older tool records and images. If needed, it can also omit older turns. Only the outgoing request changes. Your saved chat stays intact, but the model may no longer see some earlier details. The current request must still fit the model's context window.

Image diagnostics now check the actual request and distinguish earlier images, current uploads and tool results. A retry can replace earlier images with placeholders while keeping current attachments. CodexMM makes at most two retries for these compatibility errors.

Check **v0.3.12** on the startup screen, reopen the affected chat and send a short follow-up. Windows also shows the version in Model settings and the launcher log.

### Upgrading on Windows

**Windows Setup now checks for a running CodexMM before replacing files.** Save your work and run Setup in the existing installation directory. Setup asks before closing that installation's processes. If they stay open, it asks again before forcing them to exit, which can discard unsaved work.

If you decline or the files are still locked, quit the old instance completely and retry. Do not skip locked files. Silent upgrades stop without forcing processes to close. Upgrades preserve credentials, settings and chats. No separate cleanup download or uninstall is needed.


## One release for three platforms

Install the official desktop app first. CodexMM includes neither the official app nor account credentials.

| Platform | Download | Installation |
| --- | --- | --- |
| Windows x64 | [Setup](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Launcher-Setup.exe) | Run Setup and double-click CodexMM. |
| macOS Apple silicon (preview) | [DMG](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-macOS-arm64.dmg) | Drag CodexMM to Applications. The app is ad-hoc signed and has no Apple notarization. Gatekeeper may block it. |
| Ubuntu / Debian x64 (preview) | [DEB](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Linux-amd64.deb) | Run `sudo apt install ./CodexMM-Linux-amd64.deb` in Downloads. |
| Fedora x64 (preview) | [RPM](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Linux-x86_64.rpm) | Run `sudo dnf install ./CodexMM-Linux-x86_64.rpm` in Downloads. |

**macOS and Linux** — Open CodexMM from Applications, choose Configure, edit one provider in the text editor, save, reopen and choose Start. Discovery runs at startup. The graphical key form and pre-save validation below are Windows features. Live chats, the native picker, Queue and MCP still need signed-in verification on the preview platforms.

- For Qwen set `QWEN_API_KEY`. For other providers see [Custom API](#custom-api).
- Set `DEEPSEEK_API_KEY` for DeepSeek, or `ARK_API_KEY`, `ARK_ACCESS_KEY_ID` and `ARK_SECRET_ACCESS_KEY` for Doubao.
- Set `CURSOR_API_KEY` for Cursor. First use downloads its SDK. Sign in to the local Antigravity CLI and optionally specify the absolute path to `agy` in `ANTIGRAVITY_CLI`.
- Find `.env`, `.picker-profile` and `launcher.log` in `~/Library/Application Support/CodexMM` on macOS or `~/.local/share/codexmm` on Linux. Keep the plaintext keys private. If detection fails, set `CODEXMM_DESKTOP` to the absolute path of the official executable.
- To uninstall, move the Mac app to Trash or run `sudo apt remove codexmm` or `sudo dnf remove codexmm`. Personal data stays in the directory above.

[Read the v0.3.12 release notes](https://github.com/joinwell52-AI/CodexMM/releases/tag/v0.3.12)

## Windows uninstall and troubleshooting

- **Fixed incomplete personal data removal.** If you choose to erase personal data, the uninstaller removes and verifies `.env` and `.picker-profile` separately, including paths longer than 260 characters. If a file is locked, close the app using it and click Retry. Silent uninstall keeps personal data.
- **CodexMM-Launcher-Setup.exe** installs or upgrades CodexMM. The uninstaller checks for running processes associated with this installation and asks before forcing them to close.
- [Standalone cleanup tool](https://github.com/joinwell52-AI/CodexMM/releases/latest/download/CodexMM-Cleanup.exe) runs independently after a previous uninstall. Save it outside the old installation folder, run it and select the leftover CodexMM folder. If the app is still installed, uninstall it in Windows first.
- **Choose No at the personal data prompt** to keep API keys, settings and chat history. Choosing Yes permanently deletes them.

## Windows startup and settings

- **Welcome screen.** Review the built-in providers and Custom API and open their settings directly. The detected Antigravity CLI path is shown automatically.
- **Save checks your changes first.** Built-in providers check model discovery. Custom API sends synthetic chat and tool requests that may incur charges. A failed chat check leaves the previous settings intact.
- **Launch separately.** Saving does not start Codex. Click **Open Codex** when ready. If an older gateway is running, exit CodexMM completely and reopen it to refresh the picker.

**Upgrading?** Close CodexMM and run the installer in the same directory to keep your `.env` and chat history.

![Earlier welcome screen, before LM Studio support](docs/assets/setup-welcome-en-US.png)

## Install and launch

1. Install the official Codex desktop app on Windows x64. Download and run `CodexMM-Launcher-Setup.exe`.
2. On the welcome screen, select **Set up** beside a provider, enter its credentials and click **Save**. Once verified, click **Open Codex**. Settings opened from **Start → CodexMM → Model settings** close after saving. Keep your local plain-text `.env` file private.
3. Choose a model in the Codex window. For future launches, double-click **CodexMM** on the desktop. The gateway runs in the background and selects a free port if the default is busy.

The installer, setup shortcuts, and launch messages support English and Simplified Chinese. They follow the Windows display language. The Codex chat window uses its own language setting.

## Set up a provider

[Qwen](#qwen) · [Custom API](#custom-api) · [DeepSeek](#deepseek) · [Doubao](#doubao) · [Cursor Composer](#cursor-composer) · [Antigravity](#antigravity) · [LM Studio](#lm-studio)

**One provider is enough.** Switch providers in the settings menu to edit several before saving. Select a model beside the chat box. If you chose **Skip this screen next time**, reopen the welcome screen via **Start → CodexMM → Welcome**.

### Qwen

1. Get an Alibaba Cloud Model Studio API key for Beijing. CodexMM uses the [Responses API](https://help.aliyun.com/zh/model-studio/compatibility-with-openai-responses-api) at `https://dashscope.aliyuncs.com/compatible-mode/v1`.
2. On Windows choose **Model settings → Qwen · Alibaba Cloud**, paste the key and save. On macOS and Linux set `QWEN_API_KEY` in the launcher's `.env`.
3. Reopen CodexMM and select **Qwen · qwen3.6-plus** beside the chat box. Discovery filters the catalog for supported chat families. Check your account permissions if inference fails.

### Custom API

On Windows select **Model settings → Custom API**, enter a trusted API URL, model ID and the provider's key, then choose **Test and save**. Changing the address clears the key field. On macOS and Linux use **Configure** and edit the following fields. Replace the example values and restart CodexMM.

```dotenv
CUSTOM_BASE_URL=https://example.com/v1
CUSTOM_MODEL_ID=model-a,model-b
CUSTOM_API_KEY=
```

- Enter exact model IDs separated by commas. Leave the key blank only for a service that accepts anonymous requests. For another endpoint add a second set of fields using `CUSTOM_2_` in place of `CUSTOM_`.
- Use HTTPS, or HTTP on loopback. A base URL tries Responses first and may fall back to Chat Completions. A full URL ending in `/responses` or `/chat/completions` selects one protocol. Chat Completions returns the reply all at once.
- Testing sends synthetic text and a simulated function call. It may incur API charges. The probe uses no chat history or real tools. **Tools** means a simulated round trip worked. **Chat only** means only text passed. Custom routes currently accept text. Real conversations send context and relevant tool results to the selected endpoint.
- Windows saves the edited group only if all its models pass chat. Models entered in the file are tested at startup. Successful checks are cached locally for unchanged settings. Fully exit and reopen CodexMM to refresh the picker.

### DeepSeek

1. Create a key on the [DeepSeek API platform](https://platform.deepseek.com/api_keys).
2. Select **DeepSeek** and paste the key into **API Key** (`DEEPSEEK_API_KEY`). CodexMM uses it to load the model list and send requests. Leave other providers unconfigured if you only use DeepSeek.

![DeepSeek setup with one API Key field](docs/assets/setup-deepseek-en-US.png)

### Doubao

Select **Doubao (Volcengine Ark)**. Enable the models you want in Ark and fill in all three fields.

| Field | Where to get it and what it does |
| --- | --- |
| API Key | Create an [Ark API key](https://docs.volcengine.com/docs/ark/api-key?lang=en) for inference (`ARK_API_KEY`). |
| Access Key ID | Enter the ID from a [Volcengine access key pair](https://docs.volcengine.com/docs/iam/api-access-key-management?lang=en) with permission to query enabled models (`ARK_ACCESS_KEY_ID`). |
| Secret Access Key | Enter the matching secret (`ARK_SECRET_ACCESS_KEY`). CodexMM uses this pair to call `ListModelActivations` and filter the picker. |

![Doubao setup with the Ark API Key, Access Key ID and Secret Access Key fields](docs/assets/setup-doubao-en-US.png)

### Cursor Composer

1. Get a Cursor API key from the [Cursor dashboard](https://cursor.com/dashboard?tab=cloud-agents). Select **Cursor Composer** and paste it into **API Key** (`CURSOR_API_KEY`).
2. On first use the Windows launcher downloads the Cursor SDK from npm. Allow a few minutes and keep the computer online. The picker shows the Composer models returned for your account.

![Cursor Composer setup with the API Key field and first-use SDK notice](docs/assets/setup-cursor-en-US.png)

### Antigravity

1. Install the [Antigravity CLI](https://antigravity.google/docs/getting-started/) with ACP support and sign in using your subscription account. This route uses the CLI login and requires no Gemini API key.
2. **CodexMM automatically checks the default CLI location** (`%USERPROFILE%\.gemini\bin\agy.exe`) at launch. If you signed in there, leave the path blank. Only for a custom installation, select **Antigravity** in Model settings and enter the full path to `agy.exe` (`ANTIGRAVITY_CLI`), including the filename.

![Antigravity setup with the optional path to agy.exe](docs/assets/setup-antigravity-en-US.png)

## Reasoning and output

New DeepSeek and Doubao chats default to the highest effort (Codex `xhigh` maps to provider `max`). Lower the effort in the picker to reduce latency and cost. Cursor and Antigravity manage reasoning themselves. CodexMM forwards explicit output budgets and otherwise leaves reply length to the provider. Long tool results can consume the context window. Set `CODEXMM_TOOL_OUTPUT_TOKENS` in `.env` only if you want a smaller budget.

## Local data and Weixin Bridge

The default installation path is `%LOCALAPPDATA%\Programs\CodexMM Launcher`. Your regular Codex app and CodexMM can run side by side. CodexMM stores chats and window settings in `.picker-profile` and launch logs in `logs/launcher.log`. Upgrading in the same directory preserves the local `.env` and chat data.

[Weixin Bridge](https://github.com/joinwell52-AI/weixin-bridge) is a separate project. To continue a chat from Weixin, follow its setup instructions to connect the intended CodexMM chat, then choose a model in that chat.

## Build from source

On Apple silicon or Linux x64, run `python3 installer/package-unix.py` on the target system. Use the macOS command-line tools or the Linux `rpm` and `dpkg` build tools. The script checks the bundled Node.js archive and writes the packages to `dist/`.

The [release workflow](.github/workflows/packages.yml) builds all three platforms for each version tag. It creates a GitHub release draft only after all installation checks pass and all five downloads are present.

On Windows, install Python 3.9 or newer, Pillow, and Inno Setup 6.7. Download the official `node-v24.24.0-win-x64.zip` archive. The build checks the Node.js archive SHA-256. Provide the paths to `ISCC.exe` and `ChineseSimplified.isl` from Inno Setup.

```powershell
python package-windows.py node-v24.24.0-win-x64.zip --iscc 'C:\Path\To\ISCC.exe' --zh-cn 'C:\Path\To\ChineseSimplified.isl'
```

The installer is written to `dist/CodexMM-Launcher-Setup.exe`.

The source is available under the [MIT License](LICENSE). The bundled Node.js runtime ships with its license. The optional Cursor SDK comes from npm under Cursor's terms. CodexMM Launcher is an independent community project.
