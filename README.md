# Tide for Paseo

Triage individual conversations without archiving their workspaces. When two chats share a workspace, you can snooze one and keep the other in view.

[简体中文](README.zh-CN.md) · [MIT](LICENSE)

<img src="assets/tide.png" alt="Tide in English with example conversations grouped by status" width="330"> <img src="assets/tide-zh.png" alt="Tide in Simplified Chinese with sample data" width="307">

## Install

Use Paseo **0.16.0+** on both the host and client. Review the source before installing. Paseo plugins run with the daemon user's permissions.

```sh
paseo plugin add git:sy1995/paseo-tide
```

In Settings → Sidebar → Sidebar view, choose **Tide**. On clients with the sidebar toggle, search for Tide in the Command Center. No additional runtime dependencies are required for the sidebar.

## Daily use

- **Status** groups top-level conversations by what needs attention. Closed runtimes stay visible. Activity age appears in minutes, hours or days. Workspace pins do not inflate the count.
- A pulsing dot marks active chats, including pinned ones. Tide follows visible subagent links across connected hosts and shows active children on the parent, even between turns. Background work also counts. Enable Reduce Motion for a static dot.
- **Project** groups chats by project name. Select the filter icon beside search to narrow both lists and workspace pins. Select multiple values within a category, then combine categories. Filters and collapsed sections reset when the sidebar unmounts.
- **Settled** keeps the last settlement per chat, including reopened conversations. ✓ moves the current chat to Settled and can open the next visible chat that needs you. Use the return arrow to bring it back.
- **Clock** pins a conversation or snoozes it. Choose a preset, enter a duration or open **Date & time**. Tap the month heading to jump to a different year and month, then choose a day and local time. Snoozed rows show time to wake, a short weekday within the week, or a local date for later reminders. Reopen the picker to see or edit the exact time. Tomorrow and Monday use 09:00 on your device. New turns, completions or approvals on the plugin host can wake a snoozed chat early. No system notifications.
- **Pinned** combines Paseo and Tide pins. A workspace with one top-level chat shares its native pin with that chat. Pinning or unpinning it in Tide updates Paseo. If the workspace has no chats or several, its pin opens the workspace and each chat can be pinned separately. Search and filters never change this decision.
- The **pencil** edits a pinned workspace name. A native unpin can be undone. Settled pins remain accessible with their status, snoozed chats return to Pinned when they wake, and permission requests stay visible.

Commands include `/tide settle`, `/tide wake`, `/tide 45m`, `/tide 3h`, `/tide 2d`, `/tide tomorrow`, `/tide monday` and `/tide forever`. Slash commands do not navigate to another conversation.

Interface languages follow Paseo. English, Simplified Chinese, Japanese, Korean, Spanish, French, Brazilian Portuguese, Russian and Arabic are included. Screenshots use the sidebar component rendered with React Native Web and fictional data.

## Data and optional titles

Tide reads metadata for connected hosts and saves chat IDs, timestamps and flags in `$PASEO_HOME/plugin-data/paseo-tide/marks.json` (default home `~/.paseo`). Each installation observes its own host’s lifecycle events. Same-name projects share a group. Use the host filter to separate them.

**Off by default.** Automatic titles run only on the plugin host. Enabling them for a host permits processing eligible conversations there, including conversations opened from other devices. Obtain consent from everyone sharing that host. Keep the feature off for sensitive work.

After a successful turn, Tide reads recent timeline entries, selects user text and the last assistant response, and sends the current title and up to four excerpts of at most 320 characters each to OpenAI through the authenticated Codex CLI. It skips tool results, attachments, background helpers and subagents. It filters common credentials, URLs and contact details. Filtering is imperfect. Requests consume quota. No separate API key is required.

To opt in on a trusted Mac with the `paseo` and `codex` commands available, sign in to Codex with access to GPT-6.1 Terra. Create `$PASEO_HOME/plugin-data/paseo-tide/titles.json` with the following contents **only if absent**. Otherwise edit the existing file and keep its managed entries.

```json
{"enabled":true,"locale":"en","managed":{}}
```

Supported title locales are `en`, `zh-CN`, `ja`, `ko`, `fr`, `es`, `pt-BR`, `ru` and `ar`. Omitted locale defaults to Simplified Chinese. Set enabled to false to stop processing. Reload with `paseo plugin reload paseo-tide` after changes.

Tide runs ephemeral, read-only Codex sessions at low reasoning effort with shell tools, apps, plugins, hooks, web search and memories disabled. It asks for a change only for a raw opening line or a material shift of topic. Tide checks the current title again, uses the Paseo CLI to apply agent names and saves title hashes, locks and turn IDs. Existing custom titles are left alone. Only tracked workspaces with one top-level chat can follow a title change. Use `/tide lock` to opt a chat out or `/tide auto` to enroll its current title for future turns.

## Development

Use Node 22.18+ with npm. Run `npm ci --ignore-scripts`, `npm run typecheck` and `npm test`. Tests use fixtures and do not invoke an AI model. The local plugin can be installed with `paseo plugin add "$PWD"`.
