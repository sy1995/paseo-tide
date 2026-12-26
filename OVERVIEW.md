# Tide

Tide adds a conversation sidebar to Paseo. Each top-level chat can be settled, pinned or snoozed independently, even when several chats share a workspace. See what needs approval, find a closed conversation, or filter by host, project and workspace label.

Choose **Tide** in Settings → Sidebar → Sidebar view. Use the clock for reminders and ✓ to settle a chat without archiving it. Settled keeps a history of reopened chats. The pencil edits a native workspace title. The interface follows Paseo’s language in English, Simplified Chinese, Japanese, Korean, Spanish, French, Brazilian Portuguese, Russian and Arabic.

Requires Paseo 0.16.0 or later. Tide reads connected hosts’ workspace and conversation metadata and stores IDs, flags and timestamps on the plugin host. Reminders are visible in the sidebar. Turn events come from the host running Tide.

## Optional automatic titles

Off by default. Enabling this host-wide feature requires a trusted local installation of the Paseo CLI and an authenticated Codex CLI with GPT-6.1 Terra access. It consumes model quota. The host administrator enables it in the plugin’s titles.json file as described in the repository.

After eligible turns, Tide reads recent conversation history and sends the current title and up to four filtered text excerpts to OpenAI through Codex. Filtering cannot guarantee removal of sensitive data. Leave this off for private chats or hosts shared with people who have not agreed. Tide stores title fingerprints and turn IDs, and uses the Paseo CLI to rename chats. Manually renamed chats are protected. Use `/tide lock` to stop updates for one chat.
