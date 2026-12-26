import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import start from "../index.server.ts";
import { change, deadline, shelf, nextItem, age } from "../shared/model.ts";
const now = Date.now(),
  agent = {
    id: "a",
    status: "idle",
    attentionReason: "finished",
    requiresAttention: true,
  };
test("settling does not archive, later activity restores pin", () => {
  const m = change({ pin: true }, "settle", now);
  assert.equal(shelf(agent, m, now), "已处理");
  for (const op of ["start", "finish", "urgent", "wake"])
    assert.equal(shelf(agent, change(m, op, now), now), "置顶");
});
test("snooze deadlines and indefinite mode", () => {
  for (const [s, t] of [
    ["30m", 1800000],
    ["1h", 3600000],
    ["2d", 172800000],
  ]) {
    const u = deadline(s, now);
    assert.equal(u, now + t);
    const m = change({}, "later", now, u);
    assert.equal(shelf(agent, m, u - 1), "稍后");
    assert.equal(shelf(agent, m, u), "待查看");
  }
  assert.equal(
    shelf(agent, { until: deadline("forever", now) }, now + 1e10),
    "稍后",
  );
  for (const s of ["0m", "-1h", "10", "1y", ""])
    assert.throws(() => deadline(s, now));
  assert.throws(() => change({}, "later", now, now - 10));
});
test("local morning presets cross year and week", () => {
  const t = new Date(2026, 11, 31, 23).getTime();
  assert.equal(deadline("tomorrow", t), new Date(2027, 0, 1, 9).getTime());
  assert.equal(deadline("monday", t), new Date(2027, 0, 4, 9).getTime());
});
test("permission cannot be hidden and running work can snooze", () => {
  assert.equal(
    shelf({ ...agent, attentionReason: "permission" }, { until: 0 }, now),
    "待决定",
  );
  assert.equal(
    shelf({ ...agent, status: "running" }, { until: 0 }, now),
    "稍后",
  );
  for (const op of ["urgent", "finish", "start"])
    assert.notEqual(shelf(agent, change({ until: 0 }, op, now), now), "稍后");
});
test("next visible wraps, never jumps to self", () => {
  const a = { key: "a" },
    b = { key: "b" };
  assert.equal(nextItem([a, b], "a"), b);
  assert.equal(nextItem([a, b], "b"), a);
  assert.equal(nextItem([a], "a"), undefined);
  assert.equal(nextItem([], "a"), undefined);
});
test("server subscription, restart, event handling and per-chat isolation", async () => {
  process.env.PASEO_HOME = mkdtempSync(join(tmpdir(), "tide-test-"));
  const api = {},
    hooks = {},
    s = {
      handle: (k, f) => (api[k.name] = f),
      addHook: (k, f) => {
        hooks[k] = f;
        return () => delete hooks[k];
      },
    };
  let db;
  function listen() {
    const controller = new AbortController();
    const done = api["tide.marks"](
      {},
      {
        signal: controller.signal,
        push: async (event) => {
          db = event.marks;
        },
      },
    );
    return () => {
      controller.abort();
      return done;
    };
  }
  let stop = start(s);
  const first = listen();
  const send = api["tide.edit"];
  send({ id: "a", op: "settle" });
  send({ id: "b", op: "later", until: 0 });
  assert.throws(() => send({ id: "__proto__", op: "later", until: 0 }));
  await first();
  stop();
  stop = start(s);
  const off = listen();
  assert.ok(db.a.settled);
  assert.equal(db.b.until, 0);
  await hooks["agent.turn.before"]({ agent });
  assert.ok(db.a.lastSettled);
  assert.equal(db.a.settled, undefined);
  assert.equal(db.b.until, 0);
  await hooks["agent.turn.after"]({
    agent: { id: "b" },
    outcome: { kind: "canceled" },
  });
  assert.equal(db.b.until, 0);
  await hooks["agent.permission.before"]({ agent: { id: "b" } });
  assert.ok(db.b.woke);
  await hooks["agent.archive.after"]({ agent: { id: "b" } });
  assert.deepEqual(Object.keys(db), ["a"]);
  await off();
  stop();
});
test("finished agents stay ready after opening until explicitly handled", () => {
  const read = { ...agent, requiresAttention: false, attentionReason: null };
  const m = change({}, "finish", now);
  assert.equal(shelf(read, m, now), "待查看");
  assert.equal(shelf(read, change(m, "settle", now), now), "已处理");
});
test("activity age uses elapsed minutes, hours and days", () => {
  for (const [mins, text] of [
    [-1, "刚刚"],
    [0, "刚刚"],
    [1, "1 min"],
    [59, "59 min"],
    [60, "1 H"],
    [1439, "23 H"],
    [1440, "1 D"],
    [4320, "3 D"],
  ]) {
    assert.equal(age(new Date(now - mins * 60000).toISOString(), now), text);
  }
  assert.equal(age("invalid", now), "");
});
