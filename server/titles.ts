import type {
  PluginHookContext,
  PluginHookEvents,
} from "@getpaseo/plugin/server";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { terra, clean, type Context } from "./terra.ts";

type After = PluginHookEvents["agent.turn.after"];
type API = PluginHookContext["paseo"];
const record = z.object({
  hash: z.string(),
  turn: z.string().optional(),
  locked: z.boolean().optional(),
});
const format = z.object({
  enabled: z.boolean(),
  locale: z
    .enum(["en", "zh-CN", "ja", "ko", "es", "fr", "pt-BR", "ru", "ar"])
    .optional(),
  managed: z.record(z.string(), record),
});
export function digest(title: string | null | undefined) {
  return createHash("sha256")
    .update(title ?? "")
    .digest("hex");
}
// The public SDK can rename workspaces, but only Paseo's CLI exposes agent names.
async function rename(id: string, title: string, signal: AbortSignal) {
  const local = join(homedir(), ".local/bin/paseo");
  await promisify(execFile)(
    existsSync(local) ? local : "paseo",
    ["agent", "update", id, "--name", title, "--json"],
    {
      signal,
      timeout: 12000,
      maxBuffer: 1024 * 1024,
      cwd: homedir(),
    },
  );
}
export function titleService(
  dir: string,
  model = terra,
  setName = rename,
  delay = 3000,
) {
  const file = join(dir, "titles.json");
  let state: z.infer<typeof format> = { enabled: false, managed: {} };
  try {
    if (existsSync(file))
      state = format.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    console.warn("Tide: invalid title preferences, automatic titles paused");
  }
  const save = (id: string, value: z.infer<typeof record> | null) => {
    if (value) state.managed[id] = value;
    else delete state.managed[id];
    writeFileSync(file + ".tmp", JSON.stringify(state), { mode: 0o600 });
    renameSync(file + ".tmp", file);
  };
  const jobs = new Map<string, AbortController>();
  const cancel = (id: string) => {
    jobs.get(id)?.abort();
    jobs.delete(id);
  };
  let stopped = false;
  let tail = Promise.resolve();
  async function run(
    { agent, turnId }: After,
    paseo: API,
    signal: AbortSignal,
  ) {
    const id = agent.id;
    const ref = paseo.agents.ref(id);
    const current = (await ref.refresh())?.agent;
    if (
      !current ||
      current.archivedAt ||
      current.background ||
      current.internal ||
      current.activeTurn ||
      ("nextTurnPending" in current && current.nextTurnPending) ||
      current.status !== "idle" ||
      current.labels?.["paseo.parent-agent-id"] ||
      current.title !== agent.title
    )
      return;
    const prev = state.managed[id];
    if (
      prev?.locked ||
      prev?.turn === turnId ||
      (prev && prev.hash !== digest(current.title))
    )
      return;
    const page = await ref.timeline.refetch({
      direction: "tail",
      limit: 24,
      wholeTurns: true,
      projection: "projected",
    });
    const lines = page.entries.filter(
      (e) =>
        e.item.type === "user_message" || e.item.type === "assistant_message",
    );
    const latest = lines.at(-1);
    if (!turnId || latest?.turnId !== turnId) return;
    const users = lines.filter((e) => e.item.type === "user_message");
    const first = users[0]?.item;
    if (
      first?.type !== "user_message" ||
      !users.some((e) => e.turnId === turnId)
    )
      return;
    const initial = first.text
      .trim()
      .split(/\r?\n/)[0]
      .replace(/\s+/g, " ")
      .slice(0, 60)
      .trim();
    // Never guess ownership of a pre-existing custom title.
    if (!prev && current.title && (page.hasOlder || current.title !== initial))
      return;
    const title = clean(current.title ?? "");
    if (current.title && !title && !/^https?:\/\//i.test(current.title)) return;
    const messages: Context["messages"] = [];
    for (const e of lines) {
      const m = e.item;
      if (m.type === "user_message") {
        const text = clean(m.text);
        if (!text && e.turnId === turnId) return;
        if (text) messages.push({ role: "user", text });
      } else if (m.type === "assistant_message" && e === latest) {
        const text = clean(m.text);
        if (text) messages.push({ role: "assistant", text });
      }
    }
    const requests = messages.filter((x) => x.role === "user");
    const last = requests.at(-1)?.text;
    if (
      !last ||
      /^(?:Tasks:|Answers to your questions:|\[System|<system)/i.test(last)
    )
      return;
    if (
      prev &&
      /^(?:好[的啊]?|嗯|行|[oO][kK]|可以[啊的]?|确认|继续(?:吧|做)?|谢谢|收到|yes|go on)[。！.! ]*$/i.test(
        last,
      )
    )
      return;
    signal.throwIfAborted();
    const next = await model(
      {
        title,
        locale: state.locale,
        initial: !prev,
        messages: messages.slice(-4),
      },
      signal,
    );
    signal.throwIfAborted();
    if (!next || next === current.title) {
      save(id, { hash: digest(current.title), turn: turnId });
      return;
    }
    const fresh = (await ref.refresh())?.agent;
    if (
      !fresh ||
      fresh.title !== current.title ||
      fresh.status !== "idle" ||
      fresh.archivedAt ||
      ("nextTurnPending" in fresh && fresh.nextTurnPending) ||
      fresh.activeTurn ||
      fresh.lastUserMessageAt !== current.lastUserMessageAt
    )
      return;
    signal.throwIfAborted();
    await setName(id, next, signal);
    save(id, { hash: digest(next), turn: turnId });
    const wid: string | undefined = current.workspaceId;
    if (!wid || !state.managed[wid] || signal.aborted) return;
    const ws = paseo.workspaces.ref(wid);
    // Earlier servers don't support workspaceId or excludeSubagents filters.
    // Check the returned rows ourselves and fail closed on an incomplete page.
    let cursor: string | undefined;
    let found = false;
    const seen = new Set<string>();
    do {
      const filter =
        "nextTurnPending" in fresh
          ? { workspaceId: wid, excludeSubagents: true, includeArchived: false }
          : { includeArchived: false };
      const peers: Awaited<ReturnType<API["agents"]["list"]>> =
        await paseo.agents.list({ filter, page: { limit: 100, cursor } });
      for (const { agent: peer } of peers.entries) {
        if (
          peer.workspaceId !== wid ||
          peer.background ||
          peer.internal ||
          peer.archivedAt ||
          peer.labels?.["paseo.parent-agent-id"]
        )
          continue;
        if (peer.id !== id) return;
        found = true;
      }
      if (!peers.pageInfo.hasMore) break;
      cursor = peers.pageInfo.nextCursor ?? undefined;
      if (!cursor || seen.has(cursor) || signal.aborted) return;
      seen.add(cursor);
    } while (cursor);
    if (!found) return;
    const w = await ws.refresh();
    if (
      !w ||
      w.archivingAt ||
      state.managed[wid].hash !== digest(w.title) ||
      signal.aborted
    )
      return;
    await ws.setTitle(next);
    save(wid, { hash: digest(next) });
  }
  return {
    cancel,
    remove(id: string) {
      cancel(id);
      if (Object.hasOwn(state.managed, id)) save(id, null);
    },
    stop() {
      stopped = true;
      for (const job of jobs.values()) job.abort();
      jobs.clear();
    },
    async policy(id: string, lock: boolean, paseo: API) {
      if (!state.enabled)
        throw Error("Automatic titles are disabled on this host");
      const a = (await paseo.agents.ref(id).refresh())?.agent;
      if (
        !a ||
        a.archivedAt ||
        a.background ||
        a.labels?.["paseo.parent-agent-id"]
      )
        throw Error("Select a top-level conversation");
      cancel(id);
      save(id, { hash: digest(a.title), locked: lock });
    },
    async after(event: After, paseo: API) {
      const { agent, turnId, outcome } = event;
      if (
        !state.enabled ||
        stopped ||
        !turnId ||
        outcome.kind !== "completed" ||
        agent.background ||
        agent.parentAgentId ||
        !agent.workspaceId ||
        !/^[-\w]+$/.test(agent.id) ||
        agent.id in Object.prototype
      )
        return;
      cancel(agent.id);
      const ctl = new AbortController();
      jobs.set(agent.id, ctl);
      try {
        await wait(delay, undefined, { signal: ctl.signal });
        const job = tail.then(async () => {
          if (!ctl.signal.aborted) await run(event, paseo, ctl.signal);
        });
        tail = job.catch(() => {});
        await job;
      } catch {
        if (!ctl.signal.aborted)
          console.warn(
            "Tide: title update unavailable; retained existing titles where possible",
          );
      } finally {
        if (jobs.get(agent.id) === ctl) jobs.delete(agent.id);
      }
    },
  };
}
