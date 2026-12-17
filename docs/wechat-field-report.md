# What did it cost to take a WeChat article from a scheduled briefing to publication with DeepSeek V4.1 Flash?

[中文实测](wechat-field-report.zh-CN.md) · [CodexMM](../README.md) · Windows, December 17, 2026

At 12:30, our article was in the WeChat publication history. The headline matched. So did the time. The status still said **Under review**. Less than a minute later it changed to **Published**. We had DeepSeek open the permanent link to see what a reader would get.

You can [read the published car rental industry article on WeChat](https://mp.weixin.qq.com/s/zkvEDyyi6jEJltmb2J_u4Q) in Chinese and compare the cover and illustrations with the editorial decisions below.

We picked a low-cost Chinese model, **DeepSeek V4.1 Flash**, to find out where the money goes when a model stays on the job beyond the first draft. Our estimated model cost was **CNY 2.52 for research and writing, plus CNY 7.66 for editing, revisions and publication checks in WeChat**. That comes to **CNY 10.18** for this run. About three quarters went to work that began after the draft was ready.

## Two morning jobs in one Codex chat

We used our open-source launcher, **CodexMM**, to open the installed Codex desktop app with a separate profile and select DeepSeek in the native model picker. A local gateway routes requests to the model and passes its tool requests back to Codex for execution. See the [launcher code](../desktop-live.mjs).

We scheduled a daily car rental news briefing and a second job to read that day's research and turn it into an illustrated article for mobile readers. Codex posted both results back to the chat where we set up the jobs. All times below are Beijing time.

| Time | Event | Evidence |
| --- | --- | --- |
| 09:34:36, scheduled for 09:30 | Research started | Local command records show web requests |
| 09:46:58 | Briefing completed | Eight highlights in `research.md`, plus sources, chart ideas and suggested headlines |
| 09:55:55, scheduled for 09:50 | Writing started | A recorded command read the day's research file |
| 10:01:09 | First draft completed | `article.md`, `article.html`, two photos and six SVG charts |

All eight image paths in the HTML resolved to local files. The first job finished 8 minutes and 57 seconds before the next one started. For a repeat run, we would tell the second job to stop and notify the editor if today's file is missing. Two scheduled times alone give no guarantee that the research will be ready.

## Getting the draft into WeChat

At 11:31, we opened a separate publishing conversation and asked for a draft to review. The files connected the two chats. An editor decided when to start the second stage.

This is where **Computer Use on Windows** came in. Through Codex tools, DeepSeek inspected browser tabs, found the signed-in WeChat Official Accounts dashboard, opened the article editor and filled in the headline, byline and summary. It also had to transfer local assets, check the pasted body, set a cover and find the saved draft again.

The first attempt stalled during image upload. At 11:36 the chat reported that the tool could not verify the current browser URL. We later found an autosaved copy in the draft list. A check for the headline alone could have mistaken that incomplete copy for the finished draft.

We asked DeepSeek to continue. The version saved manually at 11:42 had a body, images and a cover. By 11:45 we had a temporary preview. We used the update time to distinguish the two copies and opened the preview to check the first screen and charts. We left the older copy alone.

## Two rounds of picture edits

The first two stock photos felt too generic for a story about fleet economics. DeepSeek replaced them with a graphic cover and an infographic. The layout was cleaner, but the rental business had disappeared from view.

Our second request was more specific. If the article discussed Hertz, why not show a rental location and its fleet? The editor chose a Hertz photo. DeepSeek used it for the lead image and the cover, then added street and charging-station photos to the body. The review notes for the 12:14 draft list three photographs and seven graphics. The eight morning images belonged to an earlier version.

This was the practical benefit of CodexMM for our editor. Feedback in the chat led to local asset work, browser edits and a fresh mobile preview. The editor still had to judge the fit and rights of the images and approve publication.

## Checking the result after the click

At 12:20 the editor authorized publication. DeepSeek submitted the article through the dashboard. WeChat requested verification. At 12:25 the chat asked for a human QR scan. Once the editor scanned it, the tool checked the title and time in the publication history.

| Check | What the record showed |
| --- | --- |
| 12:30:29 | The 12:29 entry was under review with a temporary link |
| 12:31:08 | The same headline showed Published with a permanent link |
| 12:31:49–12:32:08 | The tool opened the public page and the chat returned the link |

This run demonstrated **browser interaction on Windows** with a signed-in account, editorial approval and human verification. We did not test arbitrary native Windows apps or unattended broadcasting. Weixin Bridge can deliver messages to registered chats. This publication used the WeChat web editor.

## Why the low input price mattered

We counted **271 calls to the Computer Use interface** between the publishing request and the final response. These included inspections, waits, preview checks and retries. A call count measures neither clicks nor billed tokens. Repeated context made up much of the input, and a large share hit the cache.

The [DeepSeek price sheet](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) listed peak Flash rates of CNY 0.04 per million cached input tokens, 2 per million uncached input tokens and 8 per million output tokens. Off-peak rates were half as much. A cached input token cost one fiftieth as much as an uncached one.

| Stage | Cached input | Uncached input | Output | Estimated CNY |
| --- | ---: | ---: | ---: | ---: |
| Scheduled research and writing | 22,773,248 | 289,381 | 128,702 | 2.52 |
| WeChat before noon | 76,442,368 | 498,646 | 159,076 | 5.33 |
| WeChat after noon | 81,414,272 | 407,430 | 74,540 | 2.33 |

To check the first row, calculate 22.773248 × 0.04 + 0.289381 × 2 + 0.128702 × 8 ≈ 2.52. [Download the anonymized usage and rates](wechat-usage.csv).

We subtracted the cumulative counters at the start of each task window from those at the end, excluding an earlier spreadsheet export and unrelated chat. We used local usage timestamps to split the rates at noon Beijing time, including requests spanning that boundary. Raw records contain account and business information and remain private. **CNY 10.18 is an estimate for this run.** We did not reconcile it against a provider invoice. It excludes staff time, other services and asset costs. Revisions, page size and cache hits can change the result.

For a first trial with [CodexMM](https://github.com/joinwell52-AI/CodexMM), stop at a draft. Can it find today's research, distinguish two drafts with the same title and return an updated preview after a cover change? Each check gives the editor something concrete to inspect.
