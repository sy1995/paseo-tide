import React, { useEffect, useState } from "react";
import { View, Text, Pressable, TextInput } from "react-native";
import {
  defineTranslations,
  useTranslation,
  useAgent,
  usePaseo,
  useHosts,
  useWorkspaces,
  useWorkspace,
  type WorkspaceRef,
  useAgents,
  useRpc,
  useSubscription,
  type PluginClientContext,
  type PluginSidebarViewProps,
  type AgentRef,
} from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { feed, edit, titleMode } from "./shared/contract";
import {
  shelf,
  age,
  shelves,
  deadline,
  nextItem,
  type Mark,
  type Shelf,
} from "./shared/model";

import {
  activity,
  busyActivity,
  childActivity,
  childGroup,
  parentOf,
  topLevel,
  type Children,
} from "./shared/activity";
import { WorkPulse, useReducedMotion } from "./client/WorkPulse";
import { WakePicker } from "./client/WakePicker";
import { dateLocale, wakeLabel } from "./shared/schedule";
import { resources } from "./shared/strings";
const msgs = defineTranslations({ resources });
type Key = keyof typeof resources.en;
const groupKeys: Record<string, Key> = {
  状态: "status",
  项目: "project",
  已处理: "settled",
  稍后: "snoozed",
  主机: "hosts",
  标签: "labels",
  待决定: "decide",
  置顶: "pinned",
  待查看: "review",
  工作中: "working",
  其他会话: "others",
  重新活跃: "active",
};
type Props = PluginSidebarViewProps;
const options: [string, Key][] = [
  ["30m", "half"],
  ["1h", "hour"],
  ["3h", "three"],
  ["tomorrow", "tomorrow"],
  ["monday", "monday"],
  ["forever", "forever"],
];
function NativePin({
  item,
  p,
  onUnpin,
  renderChat,
}: {
  item: WorkspaceRef;
  p: Props;
  onUnpin: (item: WorkspaceRef) => Promise<void>;
  renderChat?: (editor: { name: string; begin: () => void }) => React.ReactNode;
}) {
  const paseo = usePaseo();
  const { t } = useTranslation(msgs);
  const [draft, setDraft] = useState<{
    original: string;
    value: string;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const w = useWorkspace(item);
  if (!w?.pinnedAt) return null;
  const c = p.theme.colors;
  const name = w.title?.trim() || w.name || w.projectDisplayName || w.directory;
  const begin = () => {
    setDraft({ original: name, value: name });
    setError("");
  };
  const save = async (unpin: boolean) => {
    if (pending || !draft) return;
    setPending(true);
    setError("");
    try {
      const handle = paseo.workspaces.ref(item);
      if (unpin) {
        await onUnpin(item);
      } else {
        const current = await handle.refresh();
        if (
          !current ||
          (current.title?.trim() || current.name) !== draft.original
        ) {
          setError(t("conflict"));
          return;
        }
        const title = draft.value.trim();
        if (!title) {
          setError(t("needName"));
          return;
        }
        if (title !== draft.original) await handle.setTitle(title);
      }
      setDraft(null);
    } catch {
      setError(t("error"));
    } finally {
      setPending(false);
    }
  };
  if (draft)
    return (
      <View
        style={{
          backgroundColor: c.surface1,
          borderRadius: 9,
          padding: 8,
          gap: 6,
        }}
      >
        <TextInput
          accessibilityLabel={t("workspace")}
          autoFocus
          value={draft.value}
          maxLength={80}
          editable={!pending}
          style={{
            color: c.foreground,
            backgroundColor: c.surface2,
            padding: 8,
            borderRadius: 6,
          }}
          onChangeText={(v) => setDraft({ ...draft, value: v })}
          onSubmitEditing={() => save(false)}
        />
        {error ? <Text style={{ color: c.statusDanger }}>{error}</Text> : null}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          {[t("unpin"), t("cancel"), t("save")].map((label, i) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={{
                paddingHorizontal: 8,
                minHeight: 36,
                justifyContent: "center",
                marginRight: i === 0 ? "auto" : 0,
              }}
              disabled={pending}
              onPress={() => (i === 1 ? setDraft(null) : save(i === 0))}
            >
              <Text
                style={{
                  color: i === 2 ? c.accent : c.foreground,
                  fontSize: 13,
                }}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  if (renderChat) return <>{renderChat({ name, begin })}</>;
  const detail = [w.projectDisplayName, w.indicatorLabel]
    .filter((v) => v && v !== name)
    .join(" · ");
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Pressable
        onLongPress={begin}
        accessibilityRole="button"
        accessibilityLabel={t("open") + " " + name}
        onPress={() => {
          p.navigation.openWorkspace(item);
          p.dismiss();
        }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          flex: 1,
          minHeight: 44,
          paddingHorizontal: 8,
          paddingVertical: 5,
          borderRadius: 9,
          backgroundColor:
            pressed || p.active.workspace?.key === item.key
              ? c.surface2
              : "transparent",
        })}
      >
        <Icon name="Pin" size={14} color={c.accent} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: c.foreground, fontSize: 14 }}>
            {name}
          </Text>
          {detail ? (
            <Text
              numberOfLines={1}
              style={{ color: c.foregroundMuted, fontSize: 11, marginTop: 3 }}
            >
              {detail}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("edit") + " " + name}
        style={{ padding: 10 }}
        onPress={begin}
      >
        <Icon name="Pencil" size={15} color={c.foregroundMuted} />
      </Pressable>
    </View>
  );
}
function Tide(p: Props) {
  const reduced = useReducedMotion();
  const paseo = usePaseo();
  const { t, locale } = useTranslation(msgs);
  const [removed, unpin] = useState<WorkspaceRef | null>(null);
  const c = p.theme.colors,
    accent = c.accent ?? c.statusSuccess;
  const [db, setDb] = useState<Record<string, Mark>>({});
  const [home, setHome] = useState<string>();
  const sync = useSubscription(feed, {}, (x) => {
    setHome(x.hostId);
    setDb(x.marks);
  });
  const markKey = ({ id, hostId }: { id: string; hostId: string }) =>
    home && hostId && home !== hostId ? hostId + "/" + id : id;
  const send = useRpc(edit);
  const [query, search] = useState(""),
    [view, setView] = useState<"状态" | "项目" | "已处理">("状态"),
    [menu, show] = useState(""),
    [custom, enter] = useState(""),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false);
  const [fold, setFold] = useState<Record<string, boolean>>({
    稍后: true,
    已处理: true,
    其他会话: false,
  });
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const hosts = useHosts();
  const [filterOpen, setFilterOpen] = useState(false);
  const [hostIds, chooseHosts] = useState<string[]>([]);
  const [projectNames, chooseProjects] = useState<string[]>([]);
  const [labels, chooseLabels] = useState<string[]>([]);
  const [section, selectSection] = useState("主机");
  const filters = hostIds.length + projectNames.length + labels.length;
  const folders = useWorkspaces({
    groupBy: (w) =>
      w.projectDisplayName ||
      w.directory.split("/").filter(Boolean).pop() ||
      t("ungrouped"),
  });
  const projects = new Map(
    folders.flatMap((g) => g.items.map((w) => [w.key, g.key] as const)),
  );
  const tags = useWorkspaces({ groupBy: (w) => w.labels ?? [] });
  const selectedWorkspaces = new Set(
    useWorkspaces({
      where: (w) =>
        (!hostIds.length || hostIds.includes(w.hostId)) &&
        (!projectNames.length ||
          projectNames.includes(projects.get(w.ref.key) ?? "")) &&
        (!labels.length ||
          w.labels?.some((label) => labels.includes(label)) === true),
    }).map((r) => r.key),
  );
  const matches = (key: string) => !filters || selectedWorkspaces.has(key);
  const history = view === "已处理";
  const q = query.trim().toLowerCase();
  // Use all top-level chats BEFORE filtering. Never promote a search result
  // to the sole chat in a shared workspace. Ref keys include host identity.
  const members = useAgents({
    where: topLevel,
    groupBy: (a) => a.workspace.key,
  });
  const sole = new Map<string, AgentRef>();
  for (const group of members)
    if (group.items.length === 1) sole.set(group.key, group.items[0]);
  const children = childActivity(
    useAgents({
      where: (a) => !a.background && !!parentOf(a),
      groupBy: childGroup,
    }),
  );
  // A workspace's waiting state is only attributable to an individual chat
  // when exactly one top-level chat owns it.
  const waiting = new Set(
    useWorkspaces({
      where: (w) => String(w.indicator) === "waiting" && !w.archivingAt,
    }).map((w) => sole.get(w.key)?.key),
  );
  function stateOf(a: Parameters<typeof topLevel>[0]) {
    return activity(a, children(a.ref), waiting.has(a.ref.key));
  }
  const native = useWorkspaces({
    where: (w) => !!w.pinnedAt && !w.archivingAt,
    orderBy: (a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? ""),
  });

  const single = new Map<string, WorkspaceRef>();
  const workspaces = useWorkspaces({ where: (w) => !w.archivingAt });
  for (const w of workspaces) {
    const chat = sole.get(w.key);
    if (chat) single.set(chat.key, w);
  }
  const inherited = new Map<string, WorkspaceRef>();
  const inheritedMarks = new Map<string, Mark>();
  for (const w of native) {
    const chat = sole.get(w.key);
    if (chat) {
      inherited.set(chat.key, w);
      inheritedMarks.set(chat.key, { ...db[markKey(chat)], pin: true });
    }
  }
  function markFor(r: AgentRef): Mark {
    return inheritedMarks.get(r.key) ?? db[markKey(r)] ?? {};
  }
  const matchingPins = useWorkspaces({
    where: (w) =>
      !history &&
      matches(w.ref.key) &&
      !!w.pinnedAt &&
      !w.archivingAt &&
      [w.title, w.name, w.projectDisplayName, w.directory]
        .join(" ")
        .toLowerCase()
        .includes(q),
    orderBy: (a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? ""),
  });
  const aliasMatches = new Set(matchingPins.map((w) => w.key));
  const shortcuts = new Set(
    matchingPins.filter((w) => !sole.has(w.key)).map((w) => w.key),
  );
  const groups = useAgents({
    where: (a) =>
      matches(a.workspace.key) &&
      topLevel(a) &&
      // A closed runtime still has a resumable, unarchived conversation.
      (!history ||
        !!(db[markKey(a)]?.settled || db[markKey(a)]?.lastSettled)) &&
      ((inherited.has(a.ref.key) && aliasMatches.has(a.workspace.key)) ||
        [a.title, a.provider, projects.get(a.workspace.key), a.cwd]
          .join(" ")
          .toLowerCase()
          .includes(q)),
    groupBy: (a) => {
      const mark = markFor(a.ref);
      const name = shelf(a, mark, now, stateOf(a));
      if (history) return name === "已处理" ? name : "重新活跃";
      // Keep an accessible pin for settled chats without waking them.
      if (mark.pin && (name === "置顶" || name === "已处理")) return "置顶";
      return view === "项目" && name !== "稍后" && name !== "已处理"
        ? "p/" + (projects.get(a.workspace.key) || t("ungrouped"))
        : name;
    },
    orderBy: (a, b) => {
      const x = markFor(a.ref),
        y = markFor(b.ref);
      if (history)
        return (
          (y.settled || y.lastSettled || 0) - (x.settled || x.lastSettled || 0)
        );
      const left = shelf(a, x, now, stateOf(a)),
        right = shelf(b, y, now, stateOf(b));
      const rank = shelves.indexOf(left) - shelves.indexOf(right);
      if (rank) return rank;
      if (left === "稍后") return (x.until || Infinity) - (y.until || Infinity);
      return (
        (y.settled ||
          y.ready ||
          y.woke ||
          y.until ||
          Date.parse(b.lastActivityAt)) -
        (x.settled ||
          x.ready ||
          x.woke ||
          x.until ||
          Date.parse(a.lastActivityAt))
      );
    },
  });
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  const rank = (k: string) =>
    k === "重新活跃"
      ? shelves.length
      : k.startsWith("p/")
        ? 2
        : shelves.indexOf(k as Shelf);
  const sorted: { key: string; items: readonly AgentRef[] }[] = [...groups];
  // Preserve Paseo's pin order across both workspace shortcuts and single chats.
  const pinned = groups.find((g) => g.key === "置顶")?.items ?? [];
  const pinnedKeys = new Set(pinned.map((r) => r.key));
  const pinRows: ({ workspace: WorkspaceRef } | { chat: AgentRef })[] = [];
  for (const w of native) {
    const chat = sole.get(w.key);
    if (chat && pinnedKeys.has(chat.key)) pinRows.push({ chat });
    else if (shortcuts.has(w.key)) pinRows.push({ workspace: w });
  }
  for (const chat of pinned)
    if (!inherited.has(chat.key)) pinRows.push({ chat });
  if (shortcuts.size && !pinned.length) sorted.push({ key: "置顶", items: [] });
  sorted.sort((a, b) => rank(a.key) - rank(b.key));
  const queue = new Set(
    useAgents({
      where: (a) => {
        if (!topLevel(a)) return false;
        const m = markFor(a.ref),
          state = stateOf(a),
          k = shelf(a, m, now, state);
        return (
          k === "待决定" ||
          k === "待查看" ||
          (k === "置顶" &&
            !busyActivity(state) &&
            !!(a.requiresAttention || m.ready || m.woke))
        );
      },
    }).map((a) => a.key),
  );
  const visible = sorted.flatMap((g) =>
    !q && !history && fold[g.key]
      ? []
      : g.items.filter((r) => queue.has(r.key)),
  );
  function open(r: AgentRef) {
    p.navigation.openAgent(r);
    p.dismiss();
  }
  async function clearNative(item: WorkspaceRef) {
    const chat = sole.get(item.key);
    // Clear any duplicate legacy flag first. If RPC fails the native pin stays visible.
    if (chat && db[markKey(chat)]?.pin)
      await send({ id: markKey(chat), op: "unpin" });
    await paseo.workspaces.ref(item).setPinned(false);
    unpin(item);
    show("");
  }
  async function act(
    r: AgentRef,
    op: "settle" | "wake" | "later" | "pin" | "unpin",
    raw?: string | number,
  ) {
    if (busy || sync.status !== "live") return;
    setBusy(true);
    warn("");
    try {
      const until =
        op === "later"
          ? typeof raw === "number"
            ? raw
            : deadline(raw ?? "", Date.now())
          : undefined;
      const workspace = single.get(r.key);
      if (op === "unpin" && inherited.has(r.key)) {
        await clearNative(inherited.get(r.key)!);
      } else if (op === "pin" && workspace) {
        await paseo.workspaces.ref(workspace).setPinned(true);
        if (removed?.key === workspace.key) unpin(null);
      } else await send({ id: markKey(r), op, until });
      show("");
      enter("");
      tick(Date.now());
      if (
        (op === "settle" || op === "later") &&
        !history &&
        r.key === p.active.agent?.key
      ) {
        const next = nextItem(visible, r.key);
        if (next) p.navigation.openAgent(next);
      }
    } catch (e) {
      warn(
        op !== "later"
          ? t("error")
          : typeof raw === "string"
            ? t("duration")
            : raw && raw <= Date.now()
              ? t("invalidDate")
              : t("error"),
      );
    } finally {
      setBusy(false);
    }
  }
  const chip = (label: string, fn: () => void, on = false) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      onPress={fn}
      style={({ pressed }) => ({
        paddingHorizontal: 6,
        minHeight: 34,
        justifyContent: "center",
        borderRadius: 8,
        backgroundColor: on || pressed ? c.surface2 : "transparent",
      })}
    >
      <Text
        style={{
          color: on ? accent : c.foreground,
          fontWeight: on ? "600" : "400",
          fontSize: 13,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
  function pick(
    key: string,
    label: string,
    chosen: string[],
    set: (ids: string[]) => void,
  ) {
    const on = chosen.includes(key);
    return (
      <Pressable
        key={key}
        accessibilityRole="checkbox"
        accessibilityLabel={t("filter") + " " + label}
        accessibilityState={{ checked: on }}
        onPress={() =>
          set(on ? chosen.filter((v) => v !== key) : [...chosen, key])
        }
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: 36,
          paddingHorizontal: 9,
        }}
      >
        <Icon
          name={on ? "SquareCheck" : "Square"}
          color={on ? accent : c.foregroundMuted}
          size={15}
        />
        <Text
          style={{ flex: 1, fontSize: 13, color: on ? accent : c.foreground }}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  const hostOptions = new Map(hosts.map((h) => [h.serverId, h.label]));
  for (const w of folders.flatMap((g) => g.items))
    if (w.hostId && !hostOptions.has(w.hostId))
      hostOptions.set(w.hostId, w.hostId);
  const ordered = (xs: readonly { key: string }[]) =>
    xs.map((g) => g.key).sort((a, b) => a.localeCompare(b));
  return (
    <View style={{ flex: 1, paddingHorizontal: 8 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 2,
          flexWrap: "wrap",
        }}
      >
        <Text
          style={{
            color: c.foreground,
            fontSize: 16,
            fontWeight: "700",
            minWidth: 75,
            flex: 1,
          }}
          numberOfLines={1}
        >
          {"Tide · " + count}
        </Text>
        {(["状态", "项目", "已处理"] as const).map((v) =>
          chip(
            t(groupKeys[v]),
            () => {
              setView(v);
              show("");
            },
            view === v,
          ),
        )}
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: c.surface2,
          borderRadius: 9,
          paddingHorizontal: 9,
          marginVertical: 6,
        }}
      >
        <Icon name="Search" size={14} color={c.foregroundMuted} />
        <TextInput
          value={query}
          onChangeText={search}
          placeholder={t("search")}
          placeholderTextColor={c.foregroundMuted}
          style={{ color: c.foreground, flex: 1, padding: 8, fontSize: 13 }}
        />
        {query ? chip(t("clear"), () => search("")) : null}
        <Pressable
          accessibilityLabel={t("filters")}
          accessibilityRole="button"
          accessibilityState={{ expanded: filterOpen }}
          onPress={() => setFilterOpen(!filterOpen)}
          style={{
            minHeight: 36,
            paddingHorizontal: 5,
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
          }}
        >
          <Icon
            name="ListFilter"
            size={16}
            color={filters || filterOpen ? accent : c.foregroundMuted}
          />
          {filters ? (
            <Text style={{ color: accent, fontSize: 12 }}>{filters}</Text>
          ) : null}
        </Pressable>
      </View>
      {filterOpen || filters ? (
        <View
          style={{
            backgroundColor: c.surface1,
            borderRadius: 9,
            marginBottom: 6,
          }}
        >
          {filterOpen ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {["主机", "项目", "标签"].map((v) =>
                chip(t(groupKeys[v]), () => selectSection(v), section === v),
              )}
              {chip(t("reset"), () => {
                chooseHosts([]);
                chooseProjects([]);
                chooseLabels([]);
              })}
              {chip(t("collapse"), () => setFilterOpen(false))}
            </View>
          ) : null}
          {filterOpen ? (
            <ScrollView
              style={{ maxHeight: 160 }}
              keyboardShouldPersistTaps="handled"
            >
              {section === "主机" ? (
                [...hostOptions].map(([id, label]) =>
                  pick(id, label, hostIds, chooseHosts),
                )
              ) : section === "项目" ? (
                ordered(folders).map((v) =>
                  pick(v, v, projectNames, chooseProjects),
                )
              ) : tags.length ? (
                ordered(tags).map((v) => pick(v, v, labels, chooseLabels))
              ) : (
                <Text style={{ padding: 8, color: c.foregroundMuted }}>
                  {t("noTags")}
                </Text>
              )}
            </ScrollView>
          ) : (
            <Pressable
              accessibilityLabel={t("editFilters")}
              onPress={() => setFilterOpen(true)}
              style={{ padding: 8 }}
            >
              <Text numberOfLines={1} style={{ color: accent, fontSize: 12 }}>
                {[
                  ...hostIds.map((id) => hostOptions.get(id) ?? id),
                  ...projectNames,
                  ...labels,
                ].join(" · ")}
              </Text>
            </Pressable>
          )}
        </View>
      ) : null}
      {sync.status !== "live" ? (
        <Text style={{ color: c.statusWarning }}>
          {sync.status === "connecting" ? t("sync") : t("lost")}
        </Text>
      ) : null}
      {error ? (
        <Pressable onPress={() => warn("")}>
          <Text style={{ color: c.statusDanger }}>{error}</Text>
        </Pressable>
      ) : null}
      {removed ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>
            {t("unPinned")}
          </Text>
          {chip(
            t("undo"),
            async () => {
              try {
                await paseo.workspaces.ref(removed).setPinned(true);
                unpin(null);
              } catch {
                warn(t("error"));
              }
            },
            true,
          )}
          {chip(t("close"), () => unpin(null))}
        </View>
      ) : null}
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
        {!sorted.length ? (
          <Text style={{ color: c.foregroundMuted, padding: 14 }}>
            {q || filters
              ? t("noResults")
              : history
                ? t("noHistory")
                : t("empty")}
          </Text>
        ) : null}
        {sorted.map((g) => {
          const foldKey = history ? "history/" + g.key : g.key;
          const closed = !q && fold[foldKey];
          const rows =
            g.key === "置顶" ? pinRows : g.items.map((chat) => ({ chat }));
          return (
            <View key={g.key}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setFold({ ...fold, [foldKey]: !closed })}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 7,
                  minHeight: 38,
                }}
              >
                <Icon
                  name={closed ? "ChevronRight" : "ChevronDown"}
                  size={14}
                  color={c.foregroundMuted}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    fontWeight: "600",
                    fontSize: 13,
                    color: g.key === "待决定" ? c.statusWarning : c.foreground,
                  }}
                >
                  {g.key.startsWith("p/")
                    ? g.key.slice(2)
                    : t(
                        history && g.key === "已处理"
                          ? "current"
                          : groupKeys[g.key],
                      )}
                </Text>
                <Text
                  style={{
                    color: c.foregroundMuted,
                    paddingRight: 10,
                    fontSize: 12,
                  }}
                >
                  {rows.length}
                </Text>
              </Pressable>
              {!closed &&
                rows.map((entry) => {
                  if ("workspace" in entry)
                    return (
                      <NativePin
                        key={"workspace/" + entry.workspace.key}
                        item={entry.workspace}
                        p={p}
                        onUnpin={clearNative}
                      />
                    );
                  const r = entry.chat;
                  const mark = markFor(r);
                  const nativeWorkspace = inherited.get(r.key);
                  const chat = (editor?: {
                    name: string;
                    begin: () => void;
                  }) => (
                    <Row
                      reduced={reduced}
                      descendants={children(r)}
                      waiting={waiting.has(r.key)}
                      editor={editor}
                      key={r.key}
                      r={r}
                      mark={mark}
                      now={now}
                      p={p}
                      projects={projects}
                      open={() => open(r)}
                      toggle={() => {
                        show(menu === r.key ? "" : r.key);
                        enter("");
                      }}
                      disabled={busy || sync.status !== "live"}
                      act={(op) => act(r, op)}
                    >
                      {menu === r.key ? (
                        <View
                          style={{
                            padding: 4,
                            backgroundColor: c.surface1,
                            borderRadius: 10,
                          }}
                        >
                          <View
                            style={{ flexDirection: "row", flexWrap: "wrap" }}
                          >
                            {options.map(([raw, label]) =>
                              chip(t(label), () => act(r, "later", raw)),
                            )}
                            {chip(
                              mark.pin ? t("unpin") : t("pin"),
                              () => act(r, mark.pin ? "unpin" : "pin"),
                              true,
                            )}
                          </View>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                            }}
                          >
                            <TextInput
                              style={{
                                flex: 1,
                                padding: 8,
                                color: c.foreground,
                                backgroundColor: c.surface2,
                                borderRadius: 6,
                              }}
                              placeholderTextColor={c.foregroundMuted}
                              placeholder="45m / 2h / 3d"
                              value={custom}
                              onChangeText={enter}
                              onSubmitEditing={() => act(r, "later", custom)}
                            />
                            {chip(
                              t("later"),
                              () => act(r, "later", custom),
                              true,
                            )}
                          </View>
                          <WakePicker
                            colors={c}
                            now={now}
                            until={db[markKey(r)]?.until}
                            locale={dateLocale(locale)}
                            labels={{
                              pick: t("dateTime"),
                              save: t("later"),
                              invalid: t("invalidDate"),
                              hour: t("hourField"),
                              minute: t("minuteField"),
                            }}
                            disabled={busy || sync.status !== "live"}
                            onSave={(value) => act(r, "later", value)}
                          />
                        </View>
                      ) : null}
                    </Row>
                  );
                  return nativeWorkspace && !history ? (
                    <NativePin
                      key={r.key}
                      item={nativeWorkspace}
                      p={p}
                      onUnpin={clearNative}
                      renderChat={chat}
                    />
                  ) : (
                    chat()
                  );
                })}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function Row({
  reduced,
  descendants,
  waiting,
  editor,
  r,
  mark,
  now,
  p,
  projects,
  open,
  toggle,
  act,
  disabled,
  children,
}: {
  reduced: boolean;
  descendants?: Children;
  waiting: boolean;
  editor?: { name: string; begin: () => void };
  r: AgentRef;
  mark: Mark;
  now: number;
  p: Props;
  projects: Map<string, string>;
  open: () => void;
  toggle: () => void;
  act: (op: "settle" | "wake") => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const { t, locale } = useTranslation(msgs);
  const a = useAgent(r);
  if (!a) return null;
  const state = activity(a, descendants, waiting);
  const c = p.theme.colors,
    k = shelf(a, mark, now, state),
    active = p.active.agent?.key === r.key;
  const parked = k === "稍后" || k === "已处理";
  const approval = state === "approval";
  const moving = !parked && busyActivity(state);
  const label = (() => {
    if (k === "稍后")
      return wakeLabel(mark.until!, now, dateLocale(locale)) || t("forever");
    if (k === "已处理") return t("settled");
    if (approval) return t("waiting");
    if (state === "error") return t("failed");
    if (state === "delegated") {
      const count = descendants?.running ?? 0;
      return t("delegated") + (count > 1 ? " · " + count : "");
    }
    if (state === "background" || state === "running") return t(state);
    if (mark.until !== undefined || mark.woke) return t("awake");
    return mark.ready || a.requiresAttention ? t("review") : a.provider;
  })();
  const color =
    k === "待决定"
      ? c.statusWarning
      : moving
        ? (c.accent ?? c.statusSuccess)
        : k === "待查看"
          ? c.statusSuccess
          : c.foregroundMuted;
  return (
    <View style={{ marginBottom: 3 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderRadius: 9,
          paddingLeft: 8,
          paddingVertical: 5,
          backgroundColor: active ? c.surface2 : "transparent",
        }}
      >
        <Pressable
          onPress={open}
          onLongPress={disabled ? undefined : toggle}
          style={{ flex: 1, gap: 4, minHeight: 43, justifyContent: "center" }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: 14,
              color: c.foreground,
              fontWeight: active ? "600" : "400",
            }}
          >
            {mark.pin ? "◆ " : ""}
            {a.title || a.provider}
          </Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Text
              numberOfLines={1}
              style={{ flexShrink: 1, fontSize: 11, color: c.foregroundMuted }}
            >
              {editor && editor.name !== a.title
                ? editor.name
                : (projects.get(a.workspace.key) ?? a.provider)}
            </Text>
            {k !== "稍后" ? (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 3,
                  maxWidth: moving ? "66%" : undefined,
                }}
              >
                {moving ? <WorkPulse color={color} reduced={reduced} /> : null}
                <Text
                  numberOfLines={1}
                  style={{
                    color,
                    fontSize: 11,
                    flexShrink: 1,
                    fontWeight: moving ? "500" : "400",
                  }}
                >
                  {label}
                </Text>
              </View>
            ) : null}
            <View
              style={{
                marginLeft: "auto",
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              }}
            >
              {k === "稍后" ? (
                <Icon name="AlarmClock" color={c.accent} size={12} />
              ) : null}
              <Text
                accessibilityLabel={
                  k === "稍后" && mark.until
                    ? new Date(mark.until).toLocaleString(dateLocale(locale))
                    : undefined
                }
                numberOfLines={1}
                style={{
                  color: k === "稍后" ? c.accent : c.foregroundMuted,
                  fontSize: 11,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {k === "稍后" ? label : age(a.lastActivityAt, now, t("now"))}
              </Text>
            </View>
          </View>
        </Pressable>
        {editor ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("edit") + " " + editor.name}
            onPress={editor.begin}
            style={{ padding: 8 }}
          >
            <Icon name="Pencil" size={15} color={c.foregroundMuted} />
          </Pressable>
        ) : null}
        <Pressable
          disabled={disabled}
          accessibilityLabel={t("menu")}
          accessibilityRole="button"
          style={{ padding: 10 }}
          onPress={toggle}
        >
          <Icon name="Clock" color={c.foregroundMuted} size={16} />
        </Pressable>
        {!approval ? (
          <Pressable
            disabled={disabled}
            accessibilityLabel={parked ? t("restore") : t("settled")}
            accessibilityRole="button"
            style={{ padding: 10 }}
            onPress={() => act(parked ? "wake" : "settle")}
          >
            <Icon
              name={parked ? "Undo2" : "Check"}
              size={17}
              color={c.foregroundMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export default function setup(client: PluginClientContext) {
  const sidebar = (
    client as PluginClientContext & {
      sidebarView?: { toggle(id: string): Promise<void> };
    }
  ).sidebarView;
  const off = [
    client.addSidebarView({
      id: "tide",
      title: msgs.message("name"),
      description: msgs.message("summary"),
      Component: Tide,
    }),
    ...(typeof sidebar?.toggle === "function"
      ? [
          client.addCommandCenterItem({
            context: "global",
            id: "switch-tide",
            icon: "PanelLeft",
            title: msgs.message("toggle"),
            onSelect: () => sidebar.toggle("tide"),
          }),
        ]
      : []),
    client.addSlashCommand({
      context: "agent",
      name: "tide",
      description: msgs.message("slash"),
      argumentHint:
        "settle | wake | 30m | 2h | tomorrow | forever | lock | auto",
      async onSubmit(ctx) {
        const raw = ctx.args.trim();
        if (raw === "lock" || raw === "auto")
          await ctx.rpc(titleMode, { id: ctx.agent.id, lock: raw === "lock" });
        else if (raw === "settle" || raw === "wake")
          await ctx.rpc(edit, { id: ctx.agent.id, op: raw });
        else
          await ctx.rpc(edit, {
            id: ctx.agent.id,
            op: "later",
            until: deadline(raw, Date.now()),
          });
      },
    }),
  ];
  return () => off.forEach((f) => f());
}
