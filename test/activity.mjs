import test from "node:test";
import assert from "node:assert/strict";
import {
  activity,
  childActivity,
  childGroup,
  topLevel,
} from "../shared/activity.ts";
import { shelf } from "../shared/model.ts";
const address = (id, hostId = "main") => ({
  id,
  hostId,
  key: hostId + "/" + id,
});
const item = (id, status, parentAgent, host = "main") => ({
  id,
  hostId: host,
  ref: address(id, host),
  parentAgent,
  status,
});
const lookup = (rows) =>
  childActivity(
    Object.entries(Object.groupBy(rows, childGroup)).map(([key, group]) => ({
      key,
      items: group.map((a) => a.ref),
    })),
  );
test("subtasks aggregate by ancestry across hosts, including idle intermediate nodes", () => {
  const root = item("root", "idle");
  const other = item("root", "idle", null, "other");
  const mid = item("mid", "idle", root.ref, "other");
  const nested = item("grandchild", "running", mid.ref, "other");
  const child = item("child", "initializing", root.ref);
  const helper = { ...item("helper", "running", root.ref), background: true };
  const done = item("done", "closed", root.ref);
  const rollup = lookup([mid, nested, child, helper, done]);
  assert.equal(rollup(root.ref).running, 2);
  assert.equal(rollup(other.ref), undefined);
  assert.equal(rollup(mid.ref).running, 1);
  assert.equal(topLevel(mid), false);
  const state = activity(root, rollup(root.ref));
  assert.equal(state, "delegated");
  assert.equal(shelf(root, { ready: 1 }, 10, state), "工作中");
  assert.equal(shelf(root, { pin: true }, 10, state), "置顶");
  assert.equal(shelf(root, { until: 20 }, 10, state), "稍后");
  assert.equal(shelf(root, { settled: 1 }, 10, state), "已处理");
  assert.equal(activity(root, lookup([mid, done])(root.ref)), "idle");
});
test("label-only links, approval priority, and malformed ancestry", () => {
  const root = item("p", "running");
  const child = {
    ...item("c", "running", null, "remote"),
    labels: { "paseo.parent-server-id": "main", "paseo.parent-agent-id": "p" },
    requiresAttention: true,
    attentionReason: "permission",
  };
  assert.equal(topLevel(child), false);
  const state = activity(root, lookup([child])(root.ref));
  assert.equal(shelf(root, { until: 0 }, 99, state), "待决定");
  const cyclic = lookup([
    item("a", "running", address("b")),
    item("b", "idle", address("a")),
  ]);
  assert.equal(cyclic(address("a")), undefined);
});
test("background and initializing states supersede stale completion flags", () => {
  const a = { ...item("a", "idle"), backgroundWork: { count: 1 } };
  assert.equal(shelf(a, { ready: 1 }, 10), "工作中");
  assert.equal(activity({ ...a, status: "initializing" }), "running");
  assert.equal(
    activity({ ...a, backgroundWork: { count: 0 } }, undefined, true),
    "background",
  );
  assert.equal(
    shelf({ ...a, backgroundWork: { count: 0 } }, { ready: 1 }, 10),
    "待查看",
  );
});
