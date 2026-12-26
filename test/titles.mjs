import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { titleService, digest } from "../server/titles.ts";
import { clean, parseDecision } from "../server/terra.ts";
import { resources } from "../shared/strings.ts";
import { defineTranslations } from "@getpaseo/plugin/client";

test("all nine locales contain all UI labels", () => {
  assert.equal(Object.keys(resources).length, 9);
  defineTranslations({ resources });
  for (const row of Object.values(resources)) {
    assert.deepEqual(Object.keys(row), Object.keys(resources.en));
    assert.ok(Object.values(row).every((v) => v.trim()));
  }
});
test("strip links, files and contact details and reject sensitive lines or malformed responses", () => {
  assert.equal(
    clean("Fix https://example.org/demo and /tmp/demo for a@example.org"),
    "Fix and for",
  );
  assert.equal(clean("password=sample"), "");
  assert.equal(clean("name " + "a".repeat(44)), "name");
  for (const t of [
    "**广告**",
    "不好\n换行",
    "Only English",
    "文案 https://example.org",
    "暴露密码内容",
  ])
    assert.throws(() =>
      parseDecision(JSON.stringify({ action: "change", title: t })),
    );
  assert.equal(parseDecision('{"action":"keep","title":""}'), null);
});
function fixture(enabled = true) {
  const dir = mkdtempSync(join(tmpdir(), "tide-test-"));
  const a = {
    id: "a",
    workspaceId: "w",
    title: "Review the navigation flow",
    status: "idle",
    labels: {},
  };
  const w = { id: "w", title: "导航设计评审" };
  const data = { enabled, managed: { w: { hash: digest(w.title) } } };
  const file = join(dir, "titles.json");
  writeFileSync(file, JSON.stringify(data));
  const entries = [
    { turnId: "q", item: { type: "user_message", text: a.title } },
    { turnId: "q", item: { type: "tool_call", text: "never include" } },
    {
      turnId: "q",
      item: { type: "assistant_message", text: "完成了新建菜单设计" },
    },
  ];
  const peers = [{ agent: a }];
  const api = {
    agents: {
      ref: () => ({
        refresh: async () => ({ agent: { ...a } }),
        timeline: { refetch: async () => ({ entries }) },
      }),
      list: async () => ({ entries: peers, pageInfo: { hasMore: false } }),
    },
    workspaces: {
      ref: () => ({
        refresh: async () => w,
        setTitle: async (t) => {
          w.title = t;
        },
      }),
    },
  };
  const event = () => ({
    turnId: "q",
    outcome: { kind: "completed" },
    agent: { ...a },
  });
  const calls = [];
  const svc = titleService(
    dir,
    async (input) => {
      calls.push(input);
      return "重做导航菜单";
    },
    async (id, t) => {
      assert.equal(id, a.id);
      a.title = t;
    },
    0,
  );
  return {
    svc,
    a,
    w,
    calls,
    event,
    entries,
    peers,
    file,
    api,
    run: () => svc.after(event(), api),
  };
}
test("off by default, skipped for helpers and canceled turns", async () => {
  const off = fixture(false);
  await off.run();
  assert.equal(off.calls.length, 0);
  const f = fixture();
  for (const key of ["parentAgentId", "background"]) {
    f.a[key] = true;
    await f.run();
    delete f.a[key];
  }
  await f.svc.after({ ...f.event(), outcome: { kind: "canceled" } }, f.api);
  assert.equal(f.calls.length, 0);
});
test("new auto title, deduplication, locking, stale results and manual overrides", async () => {
  const f = fixture();
  await f.run();
  assert.equal(f.calls[0].messages.length, 2);
  assert.equal(f.a.title, "重做导航菜单");
  assert.equal(f.w.title, f.a.title);
  assert.ok(!readFileSync(f.file, "utf8").includes(f.a.title));
  await f.run();
  assert.equal(f.calls.length, 1);
  await f.svc.policy("a", true, f.api);
  await f.run();
  assert.equal(f.calls.length, 1);
  await f.svc.policy("a", false, f.api);
  f.a.title = "手动标题";
  await f.run();
  assert.equal(f.calls.length, 1);
  const h = fixture();
  h.w.title = "手动标题";
  await h.run();
  assert.equal(h.w.title, "手动标题");
  const m = fixture();
  m.peers.push({ agent: { id: "b", workspaceId: "w" } });
  await m.run();
  assert.equal(m.w.title, "导航设计评审");
  const x = fixture();
  x.entries.at(-1).turnId = "newer";
  await x.run();
  assert.equal(x.calls.length, 0);
  const y = fixture();
  y.a.title = "已手动命名";
  await y.run();
  assert.equal(y.calls.length, 0);
});
test("rechecking after inference protects concurrent edits, cancellation and a queued turn", async () => {
  for (const action of ["rename", "abort", "queue"]) {
    const f = fixture();
    const svc = titleService(
      join(f.file, ".."),
      async () => {
        if (action === "rename") f.a.title = "另外的标题";
        if (action === "abort") svc.cancel("a");
        if (action === "queue") f.a.nextTurnPending = true;
        return "重做导航菜单";
      },
      async () => f.calls.push(1),
      0,
    );
    await svc.after(f.event(), f.api);
    assert.equal(f.calls.length, 0);
  }
});
test("legacy unfiltered agent pages cannot rename shared workspaces", async () => {
  for (const shared of [false, true]) {
    const f = fixture();
    const pages = [];
    f.api.agents.list = async ({ filter, page }) => {
      assert.deepEqual(filter, { includeArchived: false });
      pages.push(page.cursor);
      return page.cursor
        ? {
            entries: [
              { agent: { id: "b", workspaceId: shared ? "w" : "other" } },
            ],
            pageInfo: { hasMore: false },
          }
        : { entries: f.peers, pageInfo: { hasMore: true, nextCursor: "p2" } };
    };
    await f.run();
    assert.deepEqual(pages, [undefined, "p2"]);
    assert.equal(f.w.title, shared ? "导航设计评审" : f.a.title);
  }
});
