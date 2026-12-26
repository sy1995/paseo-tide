import type { PluginAgentSnapshot } from "@getpaseo/plugin";
export type Agent = Pick<
  PluginAgentSnapshot,
  "id" | "status" | "attentionReason" | "requiresAttention" | "lastActivityAt"
> &
  Partial<Pick<PluginAgentSnapshot, "backgroundWork">>;

type Address = Pick<PluginAgentSnapshot, "id" | "hostId">;
const key = (ref: Address) => JSON.stringify([ref.hostId, ref.id]);

// parentAgentId alone only covers same-host children on some clients.
export function parentOf(a: PluginAgentSnapshot): Address | null {
  if (a.parentAgent) return a.parentAgent;
  const id = a.parentAgentId || a.labels?.["paseo.parent-agent-id"];
  return id
    ? {
        id,
        hostId:
          a.labels?.["paseo.parent-server-id"] || a.hostId || a.ref.hostId,
      }
    : null;
}
export const topLevel = (a: PluginAgentSnapshot) =>
  !a.background && !parentOf(a);

export type Activity =
  "approval" | "error" | "running" | "delegated" | "background" | "idle";
export type Children = { running: number; approval: boolean };
export function activity(
  a: Agent,
  children?: Children,
  waiting = false,
): Activity {
  if (
    (a.requiresAttention && a.attentionReason === "permission") ||
    children?.approval
  )
    return "approval";
  if (
    a.status === "error" ||
    (a.requiresAttention && a.attentionReason === "error")
  )
    return "error";
  if (children?.running) return "delegated";
  if (a.status === "running" || a.status === "initializing") return "running";
  if ((a.backgroundWork?.count ?? 0) > 0 || waiting) return "background";
  return "idle";
}
export const busyActivity = (state: Activity) =>
  state === "running" || state === "delegated" || state === "background";

// useAgents returns refs, not snapshots. Grouping by parent AND state makes
// changes observable even when all visible top-level refs stay identical.
export function childGroup(a: PluginAgentSnapshot) {
  const parent = parentOf(a);
  if (!parent || a.background) return "";
  const state = activity(a);
  return JSON.stringify([
    key(parent),
    busyActivity(state),
    state === "approval",
  ]);
}

type Group = { key: string; items: readonly Address[] };
export function childActivity(groups: readonly Group[]) {
  const links = new Map<string, string>();
  const active: { id: string; busy: boolean; approval: boolean }[] = [];
  for (const group of groups) {
    if (!group.key) continue;
    const [parent, busy, approval] = JSON.parse(group.key) as [
      string,
      boolean,
      boolean,
    ];
    for (const child of group.items) {
      const id = key(child);
      links.set(id, parent);
      if (busy || approval) active.push({ id, busy, approval });
    }
  }
  const result = new Map<string, Children>();
  for (const { id, busy, approval } of active) {
    const seen = new Set([id]);
    let next = links.get(id);
    while (next && !seen.has(next)) {
      seen.add(next);
      const value = result.get(next) ?? { running: 0, approval: false };
      if (busy) value.running++;
      value.approval ||= approval;
      result.set(next, value);
      next = links.get(next);
    }
  }
  return (r: Address) => result.get(key(r));
}
