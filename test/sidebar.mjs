import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import Renderer, { act } from "react-test-renderer";
import { change } from "../shared/model.ts";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const req = createRequire(import.meta.url);
function loadClient(stubs, name = "WakePicker") {
  const js = ts.transpileModule(
    readFileSync("client/" + name + ".tsx", "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
  const mod = {};
  new Function("exports", "require", js)(
    mod,
    (id) =>
      stubs[id] ?? (id.startsWith("../shared/") ? req(id + ".ts") : req(id)),
  );
  return mod;
}
const agents = ["one", "two", "three"].map((id, i) => ({
  id,
  title: id,
  ref: { key: id, id },
  workspace: { key: "w" },
  provider: "codex",
  status: i === 1 ? "running" : "idle",
  requiresAttention: i !== 1,
  lastActivityAt: new Date(1000 - i).toISOString(),
}));
test("sidebar renders, settles one agent, skips running, snoozes, searches and restores", async () => {
  let db = {},
    update,
    opened,
    Component,
    root;
  const spaces = [
    {
      ref: { key: "w", hostId: "local" },
      hostId: "local",
      labels: ["产品"],
      title: "Alpha",
      pinnedAt: "2026-11-01",
      projectDisplayName: "Demo",
    },
    {
      ref: { key: "empty", hostId: "other" },
      hostId: "other",
      labels: ["开发"],
      title: "Beta",
      projectDisplayName: "Study",
      pinnedAt: "2026-12-01",
    },
    {
      ref: { key: "other" },
      title: "Gamma",
      projectDisplayName: "Other",
      pinnedAt: null,
    },
  ];
  const stubs = {
    "react-native": {
      Pressable: "Button",
      View: "View",
      Text: "Text",
      TextInput: "Input",
    },
    "@getpaseo/plugin/client/ui": { Icon: "Icon", ScrollView: "Scroll" },
    "@getpaseo/plugin/client": {
      defineTranslations: (x) => ({ ...x, message: (k) => x.resources.en[k] }),
      useTranslation: (x) => ({
        locale: "zh-CN",
        t: (k) => x.resources["zh-CN"][k],
      }),
      useHosts: () => [
        { serverId: "local", label: "本机" },
        { serverId: "other", label: "远程" },
      ],
      usePaseo: () => ({
        workspaces: {
          ref: (r) => {
            const w = spaces.find((w) => w.ref.key === r.key);
            return {
              refresh: async () => w,
              setTitle: async (title) => {
                w.title = title;
              },
              setPinned: async (pin) => {
                w.pinnedAt = pin ? "2026-12-01" : null;
                update({ marks: db });
              },
            };
          },
        },
      }),
      useSubscription: (_c, _x, f) => {
        update = f;
        return { status: "live" };
      },
      useRpc:
        () =>
        async ({ id, op, until }) => {
          db = { ...db, [id]: change(db[id] ?? {}, op, Date.now(), until) };
          update({ marks: db });
        },
      useWorkspaces: (q) =>
        q.groupBy
          ? Object.entries(
              Object.groupBy(spaces, (w) => {
                const key = q.groupBy(w);
                return Array.isArray(key) ? (key[0] ?? "other") : key;
              }),
            ).map(([key, ws]) => ({ key, items: ws.map((w) => w.ref) }))
          : spaces
              .filter(q.where)
              .sort(q.orderBy)
              .map((w) => w.ref),
      useWorkspace: (ref) => spaces.find((w) => w.ref.key === ref.key),
      useAgent: (r) => agents.find((a) => a.id === r.id),
      useAgents: (q) => {
        const list = agents.filter(q.where).sort(q.orderBy);
        if (!q.groupBy) return list.map((a) => a.ref);
        return Object.entries(Object.groupBy(list, q.groupBy)).map(
          ([key, v]) => ({ key, items: v.map((a) => a.ref) }),
        );
      },
    },
  };
  stubs["./client/WakePicker"] = loadClient(stubs);
  stubs["./client/WorkPulse"] = loadClient(stubs, "WorkPulse");
  const js = ts.transpileModule(readFileSync("index.client.tsx", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const mod = {};
  new Function("exports", "require", js)(
    mod,
    (id) =>
      stubs[id] ??
      (id.startsWith("./") ? req("../" + id.slice(2) + ".ts") : req(id)),
  );
  mod.default({
    addSidebarView: (v) => {
      Component = v.Component;
    },
    addCommandCenterItem() {
      assert.fail("old clients have no sidebar toggle");
    },
    addSlashCommand() {},
  });
  const props = {
    theme: { colors: {} },
    active: { agent: agents[0].ref },
    dismiss: () => {},
    navigation: {
      openWorkspace: (r) => (opened = r.key),
      openAgent: (r) => (opened = r.id),
    },
  };
  await act(async () => {
    root = Renderer.create(req("react").createElement(Component, props));
  });
  try {
    const click = async (label) =>
      act(async () => {
        await root.root
          .findAllByProps({ accessibilityLabel: label })[0]
          .props.onPress();
      });
    const text = (label) =>
      root.root.findAllByType("Text").find((t) => t.props.children === label);
    const pinned = () =>
      root.root
        .findAllByType("Button")
        .map((b) => b.props.accessibilityLabel)
        .filter((v) => v?.startsWith("打开置顶工作区"));
    assert.deepEqual(pinned(), ["打开置顶工作区 Beta", "打开置顶工作区 Alpha"]);
    const searchFor = async (query) =>
      act(async () =>
        root.root.findAllByType("Input")[0].props.onChangeText(query),
      );
    const pressChip = async (label) =>
      act(async () => text(label).parent.props.onPress());
    const refresh = async () => act(async () => update({ marks: { ...db } }));
    // A finished parent can still own busy children. Keep sibling chats out.
    const child = {
      ...agents[1],
      id: "child",
      ref: { key: "child", id: "child" },
      parentAgentId: "one",
    };
    agents.push(child);
    db = { one: { ready: 1 } };
    await refresh();
    assert.ok(text("Tide · 3"));
    await searchFor("one");
    const pulses = () =>
      root.root.findAllByType(stubs["./client/WorkPulse"].WorkPulse).length;
    assert.ok(text("工作中") && text("子任务进行中"));
    assert.equal(pulses(), 1);
    child.requiresAttention = true;
    child.attentionReason = "permission";
    await refresh();
    assert.ok(text("待决定") && text("等确认"));
    assert.equal(pulses(), 0);
    child.requiresAttention = false;
    child.status = "closed";
    await refresh();
    assert.ok(!text("工作中") && text("待查看"));
    assert.equal(pulses(), 0);
    child.status = "running";
    db.one.pin = true;
    await refresh();
    assert.ok(text("置顶") && text("子任务进行中"));
    assert.equal(pulses(), 1);
    await searchFor("three");
    assert.equal(pulses(), 0);
    agents.splice(3);
    db = {};
    await searchFor("");
    await refresh();
    // Pinning an existing single chat uses the native workspace on either host.
    const solo = {
      ...agents[0],
      id: "solo",
      ref: { id: "solo", key: "other/solo", hostId: "other" },
      workspace: spaces[1].ref,
      title: "Conversation",
    };
    agents.push(
      solo,
      { ...solo, background: true },
      { ...solo, parentAgentId: "solo" },
    );
    await refresh();
    await searchFor("Beta");
    assert.ok(text("Tide · 1"));
    assert.deepEqual(pinned(), []);
    assert.equal(
      root.root.findAllByProps({ accessibilityLabel: "编辑置顶工作区 Beta" })
        .length,
      1,
    );
    assert.equal(
      root.root.findAllByProps({ accessibilityLabel: "稍后或置顶" }).length,
      1,
    );
    assert.deepEqual(db, {});
    await searchFor("Conversation");
    await click("稍后或置顶");
    await pressChip("取消置顶");
    assert.equal(spaces[1].pinnedAt, null);
    assert.deepEqual(db, {});
    await pressChip("撤销");
    assert.ok(spaces[1].pinnedAt);
    spaces[1].pinnedAt = null;
    await refresh();
    await click("稍后或置顶");
    await pressChip("置顶");
    assert.ok(spaces[1].pinnedAt);
    assert.deepEqual(db, {});
    db = { solo: { pin: true, settled: 12345 } };
    await refresh();
    assert.ok(text("置顶"));
    assert.equal(
      root.root.findAllByProps({ accessibilityLabel: "移回收件箱" }).length,
      1,
    );
    await click("编辑置顶工作区 Beta");
    await click("取消置顶");
    assert.deepEqual(db.solo, { settled: 12345 });
    assert.equal(spaces[1].pinnedAt, null);
    await pressChip("撤销");
    db = { solo: { until: 0 } };
    await refresh();
    assert.ok(text("稍后"));
    assert.ok(text("无限期"));
    assert.ok(!text("置顶"));
    db = {};
    agents.push({
      ...solo,
      id: "solo2",
      ref: { id: "solo2", key: "other/solo2" },
      title: "Hidden sibling",
    });
    await refresh();
    await click("稍后或置顶");
    await pressChip("置顶");
    assert.ok(db.solo.pin);
    assert.equal(db.solo2, undefined);
    await click("稍后或置顶");
    await pressChip("取消置顶");
    assert.ok(spaces[1].pinnedAt);
    assert.equal(db.solo.pin, undefined);
    db = {};
    agents.splice(3);
    await searchFor("");
    await refresh();
    const historical = Array.from({ length: 328 }, (_, i) => ({
      ...agents[0],
      id: "past" + i,
      ref: { id: "past" + i, key: "past" + i },
      title: "旧会话" + i,
      status: "closed",
      requiresAttention: false,
    }));
    agents.push(
      ...historical,
      { ...agents[0], background: true },
      { ...agents[0], parentAgentId: "two" },
    );
    await act(async () => update({ marks: {} }));
    assert.ok(text("Tide · 331"));
    await act(async () =>
      root.root.findAllByType("Input")[0].props.onChangeText("旧会话327"),
    );
    assert.ok(text("Tide · 1"));
    assert.equal(
      root.root.findAllByProps({ accessibilityLabel: "已处理" }).length,
      1,
    );
    agents.splice(3);
    await act(async () =>
      root.root.findAllByType("Input")[0].props.onChangeText(""),
    );
    await click("打开置顶工作区 Beta");
    assert.equal(opened, "empty");
    await click("编辑置顶工作区 Beta");
    const rename = async (name) =>
      act(async () =>
        root.root
          .findAllByProps({ accessibilityLabel: "工作区名称" })[0]
          .props.onChangeText(name),
      );
    await rename("新名称");
    await click("保存");
    assert.ok(text("新名称"));
    await click("编辑置顶工作区 新名称");
    spaces[1].title = "并发修改";
    await click("保存");
    assert.ok(text("标题已变化，请取消后重新编辑"));
    await click("取消");
    await click("编辑置顶工作区 并发修改");
    await rename("Beta");
    await click("保存");
    await click("编辑置顶工作区 Beta");
    await click("取消置顶");
    assert.equal(pinned().length, 1);
    await act(async () => text("撤销").parent.props.onPress());
    assert.equal(pinned().length, 2);
    assert.deepEqual(db, {});
    const view = async (label) =>
      act(async () => text(label).parent.props.onPress());
    await click("筛选会话");
    await click("筛选 远程");
    assert.ok(text("Tide · 0"));
    assert.deepEqual(pinned(), ["打开置顶工作区 Beta"]);
    await click("筛选 本机");
    assert.ok(text("Tide · 3"));
    await view("标签");
    await click("筛选 产品");
    assert.deepEqual(pinned(), ["打开置顶工作区 Alpha"]);
    await view("重置");
    await view("收起");
    assert.equal(pinned().length, 2);
    await view("已处理");
    assert.ok(text("暂无处理记录。点会话右侧的 ✓ 后会显示在这里。"));
    await view("状态");
    await click("已处理");
    assert.equal(pinned().length, 2);
    assert.equal(opened, "three");
    assert.ok(db.one.settled);
    await view("已处理");
    assert.equal(pinned().length, 0);
    assert.ok(text("当前已处理"));
    assert.equal(
      root.root.findAllByProps({ accessibilityLabel: "移回收件箱" }).length,
      1,
    );
    await view("状态");
    await click("稍后或置顶");
    await click("选择日期和时间");
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const year = tomorrow.getFullYear() + 1;
    await click(
      tomorrow.toLocaleDateString("zh-CN", { month: "long", year: "numeric" }),
    );
    await click("› " + year);
    await click("3月");
    const target = new Date(year, 2, 18, 17, 25);
    const day = target.toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    await click(day);
    const field = (name) =>
      root.root.findByProps({ accessibilityLabel: name }).props;
    const input = (name, value) =>
      act(async () => field(name).onChangeText(value));
    await input("小时", "25");
    assert.equal(field("稍后").disabled, true);
    await input("小时", "17");
    await input("分钟", "24");
    await click("分钟 +");
    await click("稍后");
    assert.equal(db.three.until, target.getTime());
    await act(async () =>
      root.root.findAllByType("Input")[0].props.onChangeText("three"),
    );
    assert.ok(text(day));
    assert.ok(!text("17:25"));
    await click("稍后或置顶");
    await click("选择日期和时间");
    assert.equal(field("小时").value, "17");
    assert.equal(field("分钟").value, "25");
    assert.equal(field(day).accessibilityState.selected, true);
    await act(async () => text("无限期").parent.props.onPress());
    assert.equal(db.three.until, 0);
    await act(async () =>
      root.root.findAllByType("Input")[0].props.onChangeText("one"),
    );
    assert.equal(
      root.root.findAllByProps({ accessibilityLabel: "移回收件箱" }).length,
      1,
    );
    await click("移回收件箱");
    assert.ok(db.one.woke);
    await view("已处理");
    assert.ok(text("重新活跃"));
    assert.equal(
      root.root.findAllByProps({ accessibilityLabel: "移回收件箱" }).length,
      0,
    );
    await act(async () => text("项目").parent.props.onPress());
    assert.ok(text("Demo"));
    assert.equal(pinned().length, 0);
    await act(async () =>
      root.root.findAllByType("Input")[0].props.onChangeText("beta"),
    );
    assert.deepEqual(pinned(), ["打开置顶工作区 Beta"]);
    assert.ok(!text("没有匹配的会话"));
    spaces[1].pinnedAt = null;
    await act(async () =>
      root.root.findAllByType("Input")[0].props.onChangeText(""),
    );
    assert.deepEqual(pinned(), ["打开置顶工作区 Alpha"]);
  } finally {
    await act(async () => root.unmount());
  }
});
test("new clients retain the Tide command", async () => {
  const js = ts.transpileModule(readFileSync("index.client.tsx", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const mod = {};
  new Function("exports", "require", js)(mod, (id) =>
    id.startsWith("./client/") ||
    id === "react-native" ||
    id.startsWith("@getpaseo/plugin/client")
      ? {
          defineTranslations: (x) => ({
            ...x,
            message: (k) => x.resources.en[k],
          }),
        }
      : id.startsWith("./")
        ? req("../" + id.slice(2) + ".ts")
        : req(id),
  );
  let command, selected;
  mod.default({
    sidebarView: {
      toggle: async (id) => {
        selected = id;
      },
    },
    addSidebarView() {},
    addSlashCommand() {},
    addCommandCenterItem(item) {
      command = item;
    },
  });
  await command.onSelect();
  assert.equal(selected, "tide");
});

test("12-hour picker handles noon and midnight without changing the day", async () => {
  const { WakePicker } = loadClient({
    "react-native": {
      Pressable: "Button",
      Text: "Text",
      TextInput: "Input",
      View: "View",
    },
    "@getpaseo/plugin/client/ui": { Icon: "Icon" },
  });
  const now = Date.now();
  const day = new Date(now);
  day.setDate(day.getDate() + 3);
  day.setHours(11, 15, 0, 0);
  let root, saved;
  await act(async () => {
    root = Renderer.create(
      req("react").createElement(WakePicker, {
        colors: {},
        now,
        until: +day,
        locale: "en-US",
        labels: {
          pick: "Date",
          hour: "Hour",
          minute: "Minute",
          save: "Save",
          invalid: "Invalid",
        },
        disabled: false,
        onSave: (t) => {
          saved = t;
        },
      }),
    );
  });
  const press = async (label) =>
    act(async () =>
      root.root.findByProps({ accessibilityLabel: label }).props.onPress(),
    );
  try {
    await press("Date");
    await press("Hour +");
    await press("Save");
    assert.equal(saved, day.setHours(12));
    await act(async () =>
      root.root
        .findAllByType("Text")
        .find((t) => t.props.children === "PM")
        .parent.props.onPress(),
    );
    await press("Save");
    assert.equal(saved, day.setHours(0));
  } finally {
    await act(async () => root.unmount());
  }
});
