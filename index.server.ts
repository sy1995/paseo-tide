import type { PluginServerContext } from "@getpaseo/plugin/server";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { titleService } from "./server/titles.ts";
import { marks, feed, edit, titleMode } from "./shared/contract.ts";
import { change, type Mark } from "./shared/model.ts";
export default function tide(s: PluginServerContext) {
  const dir = join(
    process.env.PASEO_HOME || join(homedir(), ".paseo"),
    "plugin-data",
    "paseo-tide",
  );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const titles = titleService(dir);
  const path = join(dir, "marks.json");
  let db: Record<string, Mark> = existsSync(path)
    ? marks.parse(JSON.parse(readFileSync(path, "utf8")))
    : {};
  const listeners = new Set<() => void>();
  function save(id: string, m: Mark) {
    const next = { ...db, [id]: m };
    if (!Object.keys(m).length) delete next[id];
    writeFileSync(path + ".tmp", JSON.stringify(next), { mode: 0o600 });
    renameSync(path + ".tmp", path);
    db = next;
    for (const fn of listeners) fn();
  }
  function event(id: string, op: "start" | "finish" | "urgent" | "remove") {
    if (
      id in Object.prototype ||
      (!Object.hasOwn(db, id) && op !== "finish" && op !== "urgent")
    )
      return;
    try {
      save(id, op === "remove" ? {} : change(db[id] ?? {}, op, Date.now()));
    } catch {
      console.error("Tide could not persist a lifecycle update");
    }
  }
  const stops = [
    s.addHook("agent.turn.before", async ({ agent }) => {
      titles.cancel(agent.id);
      event(agent.id, "start");
    }),
    s.addHook("agent.turn.after", async (payload, ctx) => {
      const { agent, outcome } = payload;
      if (
        !agent.background &&
        !agent.parentAgentId &&
        outcome.kind !== "canceled"
      )
        event(agent.id, "finish");
      if (ctx?.paseo) await titles.after(payload, ctx.paseo);
    }),
    s.addHook("agent.permission.before", async ({ agent }) => {
      if (!agent.background && !agent.parentAgentId) event(agent.id, "urgent");
    }),
    s.addHook("agent.archive.after", async ({ agent }) => {
      titles.remove(agent.id);
      event(agent.id, "remove");
    }),
  ];
  s.handle(titleMode, async ({ id, lock }, ctx) => {
    if (id in Object.prototype) throw Error("Invalid ID");
    await titles.policy(id, lock, ctx.paseo);
    return { ok: true };
  });
  s.handle(edit, ({ id, op, until }) => {
    if (id in Object.prototype) throw Error("Invalid ID");
    save(id, change(db[id] ?? {}, op, Date.now(), until));
    return { ok: true };
  });
  s.handle(feed, (_, ctx) => {
    let hostId: string | undefined;
    try {
      hostId = ctx.paseo?.agents.ref("tide").address.serverId;
    } catch {
      // Some hosts have no address until the first snapshot.
    }
    const push = () => {
      void ctx.push({ marks: db, hostId }).catch(() => listeners.delete(push));
    };
    listeners.add(push);
    push();
    // Older Paseo releases close the stream when the handler returns.
    return new Promise<void>((resolve) => {
      const disconnect = () => {
        listeners.delete(push);
        resolve();
      };
      if (ctx.signal.aborted) disconnect();
      else ctx.signal.addEventListener("abort", disconnect, { once: true });
    });
  });
  return () => {
    titles.stop();
    listeners.clear();
    stops.forEach((f) => f());
  };
}
