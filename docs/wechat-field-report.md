# CodexMM in practice: Can a third-party model take a scheduled briefing all the way to WeChat publication?

[中文实测](wechat-field-report.zh-CN.md) · [CodexMM](../README.md) · Windows, December 17, 2026

We scheduled two jobs in a Codex chat in the morning. By 10:01 we had an illustrated industry article. Around noon, our editor asked for two rounds of picture changes in chat, approved the preview and scanned a QR code.

[Open the car rental article we published on WeChat](https://mp.weixin.qq.com/s/zkvEDyyi6jEJltmb2J_u4Q) and take a look at the rental location in the lead photo. Our editor picked it after reviewing two earlier versions.

**We built CodexMM so people could choose their model and keep working in the Codex desktop app**, with its chat panel, message queue, scheduled tasks and tools.

For this run we used **DeepSeek V4.1 Flash**, one of the most affordable Chinese models available to us.

## Keep the conversation and tools when you switch models

CodexMM opens the installed desktop app with a separate profile. Configured models appear in the native picker. You can discuss a story angle with one model and switch to another in the same chat to revise the outline. While a turn is running, you can use Queue to leave a follow-up such as “Add a chart showing changes in fleet size.”

The [local gateway](../desktop-live.mjs) routes the request to the selected model. The model decides which file to read, command to run or page to inspect. Codex runs available tools under the chat’s permissions and returns the results so the model can decide what to do next.

You can also configure **MCP tools** in the separate CodexMM profile. For example, after setting up Weixin Bridge, authorizing WeChat and registering a chat, an editor away from the computer can send feedback from WeChat to that chat’s queue.

We kept the same model throughout this run. Weixin Bridge handles chat delivery. For the actual publishing work here, **Computer Use operated the WeChat web editor**.

## Two scheduled jobs handed work over through local files

We scheduled a daily car rental news briefing and a second job to read that day's research and turn it into an illustrated article for mobile readers. Codex posted both results back to the chat where we set up the jobs. All times below are Beijing time.

| Time | Event | Evidence |
| --- | --- | --- |
| 09:34:36, scheduled for 09:30 | Research started | Local command records show web requests |
| 09:46:58 | Briefing completed | Eight highlights in `research.md`, plus sources, chart ideas and suggested headlines |
| 09:55:55, scheduled for 09:50 | Writing started | A recorded command read the day's research file |
| 10:01:09 | First draft completed | `article.md`, `article.html`, two photos and six SVG charts |

The research job used local commands including `curl.exe` and `Invoke-WebRequest` to fetch web pages. The writing job listed the day’s files and read `research.md`. Keeping the material on disk let the editor inspect sources or hand the draft to a different chat.

All eight image paths in the HTML resolved to local files. The first job finished 8 minutes and 57 seconds before the next one started. For a repeat run, we would tell the second job to stop and notify the editor if today's file is missing. Two scheduled times alone give no guarantee that the research will be ready.

## Getting the draft into WeChat

At 11:31, we opened a separate publishing conversation and asked for a draft to review. The files connected the two chats. An editor decided when to start the second stage.

This is where **Computer Use on Windows** came in. Through Codex tools, the model inspected browser tabs, found the signed-in WeChat Official Accounts dashboard, opened the article editor and filled in the headline, byline and summary. It also had to transfer local assets, check the pasted body, set a cover and find the saved draft again.

The first attempt stalled during image upload. At 11:36 the chat reported that the tool could not verify the current browser URL. We later found an autosaved copy in the draft list. A check for the headline alone could have mistaken that incomplete copy for the finished draft.

We asked the model to continue. The version saved manually at 11:42 had a body, images and a cover. By 11:45 we had a temporary preview. We used the update time to distinguish the two copies and opened the preview to check the first screen and charts. We left the older copy alone.

## Two rounds of picture edits

The first two stock photos felt too generic for a story about fleet economics. The model replaced them with a graphic cover and an infographic. The layout was cleaner, but the rental business had disappeared from view.

Our second request was more specific. If the article discussed Hertz, why not show a rental location and its fleet? The editor chose a Hertz photo. The model used it for the lead image and the cover, then added street and charging-station photos to the body. The review notes for the 12:14 draft list three photographs and seven graphics. The eight morning images belonged to an earlier version.

This was the practical benefit of CodexMM for our editor. Feedback in the chat led to local asset work, browser edits and a fresh mobile preview. The editor still had to judge the fit and rights of the images and approve publication.

## Checking the result after the click

At 12:20 the editor authorized publication. The model submitted the article through the dashboard. WeChat requested verification. At 12:25 the chat asked for a human QR scan. Once the editor scanned it, the tool checked the title and time in the publication history.

| Check | What the record showed |
| --- | --- |
| 12:30:29 | The 12:29 entry was under review with a temporary link |
| 12:31:08 | The same headline showed Published with a permanent link |
| 12:31:49–12:32:08 | The tool opened the public page and the chat returned the link |

We counted **271 Computer Use interface calls** from the publishing request to the final response, including inspections, waits, preview checks and retries. This run demonstrated browser interaction on Windows with a signed-in account, editorial approval and human verification.

## Try it with a draft first

[Configure a model with tool support](../README.md#set-up-a-provider) and check that the necessary tools are available. Here are three example requests adapted from our workflow.

> Every morning at 09:30, collect important industry news, include publication dates and sources, save the highlights in today's research.md and notify me in this chat.

> At 09:50 each day, read today's research.md and create a mobile-friendly HTML article with charts. If the file is missing, stop and tell me.

> Use Computer Use to open my signed-in WeChat dashboard. Save today's article as a draft and send me a preview. Wait for approval before publishing.

Check the original chat for both scheduled results. Open the files and charts on disk. After a cover change, look for the new image in the mobile preview. These are the parts of the workflow we wanted to keep when we brought other models into Codex.
