# CodexMM in practice: Which Codex capabilities can third-party models use?

[中文实测](wechat-field-report.zh-CN.md) · [CodexMM guide](../README.md) · Windows, December 17, 2026

OpenAI is a leader in AI agents. We built CodexMM around a practical question for teams in China. Can we use a locally accessible model provider while keeping Codex scheduled tasks and computer control?

With Codex desktop installed, CodexMM can route model requests directly to a provider reachable from your network. Codex can schedule a morning briefing, and the model can use Computer Use to operate a browser, sign in to a business system, export a report and verify the file with local commands.

When the model service, tools and websites are directly reachable, there is no need to enable a proxy for model calls. CodexMM does not provide a network proxy. Desktop configuration services and third-party sign-ins have their own connectivity requirements.

**CodexMM connects your choice of model to the Codex agent framework, also called the harness.** The model interprets the request and plans the work. Codex manages conversations and tasks, runs permitted tools and returns the results to the model.

You can queue follow-ups in the native panel, schedule recurring work, process files with local commands, and operate a browser through Computer Use. Availability depends on the model, integration mode, enabled tools and permissions. For example, LM Studio's Chat only mode omits tools.

Could a model use these capabilities together to work as a digital employee, gathering materials, operating software and checking results while leaving decisions to people? We tried one operations job and one editorial job.

We used **DeepSeek V4.1 Flash**, one of the most affordable Chinese models available to us.

![Launcher · Five provider options in v0.3.10 with a clean profile.](assets/report-en-US.png)

*Launcher · Five provider options in v0.3.10 with a clean profile.*

## Why bring a model into Codex?

An operations team might need a spreadsheet today and a briefing every morning next week. To deliver either, a model needs access to the right materials, a way to operate the computer and a place to receive follow-up instructions.

**CodexMM lets you choose the model and keep the Codex working environment.** The launcher opens the installed Codex desktop app with a separate profile and adds configured models to the native picker. A [local gateway](../desktop-live.mjs) carries requests and tool calls between the model and Codex. The model decides what to do next. Codex runs available tools under the chat’s permissions and returns file contents, command output or the state of a page.

Consider a spreadsheet export. The website may still be generating the file after the click. Can the model check the download directory, inspect the workbook, count the rows and deliver a copy? Those steps together make the job useful.

## What can you delegate?

### Assign work, queue a follow-up and switch models

If you remember to ask for a separate copy while the current turn is running, add that instruction to the native **Queue** for the next turn.

![Native picker · An early Picker Lab test showing DeepSeek and Doubao. Your configured list will differ.](assets/report-picker.png)

*Native picker · An early Picker Lab test showing DeepSeek and Doubao. Your configured list will differ.*

You can also switch models in the same chat. CodexMM supports handoff across DeepSeek, Doubao, Cursor and Antigravity. It keeps selected goals, constraints, progress and recent messages separately for each thread. Notes can omit details. For important figures and final drafts, ask the next model to read the file directly.

### Operate a browser on Windows and verify the local files

**[Computer Use](https://developers.openai.com/codex/app/computer-use/) is built into the Codex desktop app.** On Windows we used it to inspect browser tabs, identify forms, enter text, click buttons and check the resulting pages. No separate third-party MCP server was needed for these actions.

Local commands and file tools can inspect downloaded spreadsheets, organize source material, generate charts and check image paths in HTML. Both jobs below involved browser interactions on Windows and local commands.

### Schedule recurring work in Codex

Use **Codex scheduled tasks** to specify what to do, when to start and where to deliver the result. The output can return to the originating chat. Keep the computer awake and CodexMM running for local jobs, with network access for online research.

### Optional extensions with MCP and Skills

For external services, configure **MCP tools** in the separate CodexMM profile. Teams can also write recurring checks as a **Skill** for future tasks.

Both cases used tools supplied with Codex. We kept the same model throughout and did not install dedicated MCP servers for the fleet system or WeChat publishing.

## Field test 1 · Delivering a fleet register

**Model tested**　DeepSeek V4.1 Flash

**Built-in Codex tools**　Computer Use handled the browser sign-in flow and export. Local commands and file tools inspected the workbook, counted rows, copied the file and compared checksums.

**Sign in → export vehicle records → inspect the workbook → deliver a copy.**

At 10:49 the model located the sign-in page and inspected the form. The flow required an organization selection and verification. At 10:53 the model checked that the business system had opened and proceeded to the vehicle register. At 10:54:46 an Excel file appeared in Downloads.

The first Python command to read the workbook failed. The model switched to local commands that inspected the worksheet data inside the Excel file. The chat reported 995 rows including one header, leaving **994 vehicle records**.

At 10:55 the model copied the file into the delivery directory, checked the two hashes and returned a link in the chat. We later compared the two files byte for byte. They matched. This confirmed the integrity of the delivered copy. Assessing the underlying fleet data still falls to the operations team.

![Follow-up check · Screenshot of a verification report generated from both Excel files. Vehicle details are omitted.](assets/report-check.png)

*Follow-up check · Screenshot of a verification report generated from both Excel files. Vehicle details are omitted.*

## Field test 2 · Producing an industry article

**Model tested**　DeepSeek V4.1 Flash

**Built-in Codex tools**　Scheduled tasks triggered research and writing. Shell commands, file editing and image inspection supported research, drafting and illustration checks. Computer Use operated the browser to save the draft, replace images and verify publication.

**Gather news → write and illustrate → lay out the draft → review → authorize publication → verify the result.**

We scheduled the recurring research and writing. Once the draft was ready, an editor decided whether it should proceed to publication.

![Assignment · One instruction created two daily tasks at 09:30 and 09:50.](assets/report-schedule.png)

*Assignment · One instruction created two daily tasks at 09:30 and 09:50.*

| Beijing time | Work | Evidence |
| --- | --- | --- |
| 09:34–09:46 | The 09:30 job started automatically and collected car rental news | Eight highlights, sources and chart suggestions in the research file |
| 09:55–10:01 | The 09:50 job read the research and wrote the article | Both photos and all six charts in the first draft resolved to local files |
| 11:31–11:45 | The editor requested layout in a separate chat and the model operated the signed-in WeChat dashboard | A draft preview opened on mobile |
| 11:46–12:14 | The editor requested two rounds of image changes | The updated preview used the rental location photo the editor selected |
| 12:20–12:32 | The editor approved publication and scanned a QR code. The model checked again | Under review changed to Published and the permanent link opened |

![Research · The first job returned the briefing to the original chat in 12 minutes 22 seconds.](assets/report-research.png)

*Research · The first job returned the briefing to the original chat in 12 minutes 22 seconds.*

![Writing · The second job returned the HTML article, editable draft and research in 5 minutes 14 seconds.](assets/report-writing.png)

*Writing · The second job returned the HTML article, editable draft and research in 5 minutes 14 seconds.*

The tricky part was identifying the right draft. The first image upload stalled, but the platform had already saved a copy with the same headline. We asked the model to continue, distinguish the copies by update time and open the preview with the body and cover. The editor could give feedback in chat and see which version had changed on the phone.

![Review · The revised draft was saved at 12:14. The editor then authorized publication.](assets/report-review.png)

*Review · The revised draft was saved at 12:14. The editor then authorized publication.*

![Chat confirming publication after the editor scanned the QR code](assets/report-published-redacted.png)

*Published · Submitted at 12:29 and confirmed in the chat at 12:32. Account name and article URL redacted.*




## What did the two runs establish?

**A third-party model working through Codex completed both workflows with people responsible for authorization and acceptance.** The operations team received a verified spreadsheet copy. The editor received a working public link. Each job encountered a failed step and continued after checking what had actually happened.

For a first trial, choose a recurring job with an outcome you can inspect. Agree on **where to get the material, what to deliver and when to wait for a person**. Open the result after the first run. Once the steps are reliable, schedule the repeatable parts.

[Install CodexMM](../README.md#install-and-launch) · [Set up a provider](../README.md#set-up-a-provider)

### Optional extension · Continue a Codex chat from WeChat

CodexMM works on its own. To continue a task from your phone, install and configure [Weixin Bridge MCP](https://github.com/joinwell52-AI/weixin-bridge) separately in the CodexMM profile. Authorize WeChat and register the target chat to send follow-ups and receive replies there.
