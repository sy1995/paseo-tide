import type { PluginAgentSnapshot } from "@getpaseo/plugin";
export type Agent = Pick<
  PluginAgentSnapshot,
  "id" | "status" | "attentionReason" | "requiresAttention" | "lastActivityAt"
>;
export const shelves = [
  "待决定",
  "置顶",
  "待查看",
  "工作中",
  "其他会话",
  "稍后",
  "已处理",
] as const;
export type Shelf = (typeof shelves)[number];
export type Mark = {
  pin?: boolean;
  settled?: number;
  lastSettled?: number;
  until?: number;
  woke?: number;
  ready?: number;
};
export type Action =
  "pin" | "unpin" | "wake" | "settle" | "later" | "start" | "finish" | "urgent";
export function change(m: Mark, op: Action, now: number, until?: number): Mark {
  const lastSettled = m.settled ?? m.lastSettled;
  const keep = {
    ...(m.pin ? { pin: true } : {}),
    ...(lastSettled ? { lastSettled } : {}),
  };
  switch (op) {
    case "pin":
      return { ...m, pin: true };
    case "unpin": {
      const { pin, ...rest } = m;
      return rest;
    }
    case "settle":
      return { ...keep, settled: now, lastSettled: now };
    case "later":
      if (
        until === undefined ||
        !Number.isSafeInteger(until) ||
        until < 0 ||
        until > 8640000000000000 ||
        (until !== 0 && until <= now)
      )
        throw Error("请选择未来时间");
      return { ...keep, until };
    case "wake":
      return { ...keep, woke: now };
    case "start":
      return keep;
    case "urgent":
    case "finish":
      return m.until !== undefined || m.settled
        ? { ...keep, woke: now }
        : { ...keep, ready: now };
  }
}
export function shelf(a: Agent, m: Mark, now: number): Shelf {
  if (a.requiresAttention && a.attentionReason === "permission")
    return "待决定";
  if (m.until !== undefined && (m.until === 0 || m.until > now)) return "稍后";
  if (m.settled) return "已处理";
  if (
    a.status === "error" ||
    (a.requiresAttention && a.attentionReason === "error")
  )
    return "待决定";
  if (m.pin) return "置顶";
  if (a.status === "running" || a.status === "initializing") return "工作中";
  return m.ready || m.woke || m.until !== undefined || a.requiresAttention
    ? "待查看"
    : "其他会话";
}
export function deadline(raw: string, now: number) {
  const s = raw.trim().toLowerCase();
  if (s === "forever") return 0;
  if (s === "tomorrow" || s === "monday") {
    const d = new Date(now);
    d.setDate(d.getDate() + (s === "tomorrow" ? 1 : (8 - d.getDay()) % 7 || 7));
    d.setHours(9, 0, 0, 0);
    return d.getTime();
  }
  const match = /^([1-9]\d{0,4})(m|h|d)$/.exec(s);
  if (!match) throw Error("请输入 30m、2h、3d 等时长");
  return (
    now +
    Number(match[1]) *
      60000 *
      (match[2] === "m" ? 1 : match[2] === "h" ? 60 : 1440)
  );
}
export function nextItem<T extends { key: string }>(
  list: readonly T[],
  current: string,
) {
  const i = list.findIndex((x) => x.key === current);
  return i < 0 ? list[0] : (list[i + 1] ?? list.slice(0, i)[0]);
}

export function age(iso: string, now: number, justNow = "刚刚") {
  const minutes = Math.floor((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 1) return justNow;
  if (minutes < 60) return minutes + " min";
  if (minutes < 1440) return Math.floor(minutes / 60) + " H";
  return Math.floor(minutes / 1440) + " D";
}
