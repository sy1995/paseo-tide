// All picker fields are local civil times. Only the resolved timestamp crosses RPC.
export type Day = { year: number; month: number; day: number };
export const dayOf = (d: Date): Day => ({
  year: d.getFullYear(),
  month: d.getMonth(),
  day: d.getDate(),
});
export function dayIndex(d: Day) {
  return Date.UTC(d.year, d.month, d.day) / 86400000;
}
export function localStamp(d: Day, hour: number, minute: number) {
  const t = new Date(d.year, d.month, d.day, hour, minute);
  // Invalid dates and gaps at the spring DST transition must not roll forward.
  if (
    t.getFullYear() !== d.year ||
    t.getDate() !== d.day ||
    t.getMonth() !== d.month ||
    t.getHours() !== hour ||
    t.getMinutes() !== minute
  )
    return NaN;
  return t.getTime();
}
export function dateLocale(language?: string) {
  const device = new Intl.DateTimeFormat().resolvedOptions().locale;
  if (!language) return device;
  if (language.includes("-")) return language;
  return device.split("-")[0] === language ? device : language;
}
export function firstWeekday(locale: string) {
  try {
    const info = new Intl.Locale(locale) as Intl.Locale & {
      weekInfo?: { firstDay: number };
      getWeekInfo?: () => { firstDay: number };
    };
    const start = info.getWeekInfo?.()?.firstDay ?? info.weekInfo?.firstDay;
    if (start) return start % 7;
    const region = info.maximize().region;
    if (
      region &&
      ["US", "CA", "JP", "KR", "BR", "AU", "TW", "IL"].includes(region)
    )
      return 0;
    return region && ["EG", "SA", "AE"].includes(region) ? 6 : 1;
  } catch {
    return 1;
  }
}
export function monthGrid(year: number, month: number, start: number) {
  const offset = (new Date(year, month, 1, 12).getDay() - start + 7) % 7;
  const count = new Date(year, month + 1, 0, 12).getDate();
  return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) => {
    const day = i - offset + 1;
    return day < 1 || day > count ? null : day;
  });
}
export function wakeLabel(until: number, now: number, locale: string) {
  const minutes = Math.ceil((until - now) / 60000);
  if (until === 0 || minutes <= 0) return "";
  if (minutes < 60) return minutes + " min";
  if (minutes < 1440)
    return (
      Math.floor(minutes / 60) +
      " H" +
      (minutes % 60 ? " " + (minutes % 60) + " min" : "")
    );
  const date = new Date(until),
    today = new Date(now);
  const days = dayIndex(dayOf(date)) - dayIndex(dayOf(today));
  if (days === 0) return Math.floor(minutes / 60) + " H";
  if (days < 7)
    return (
      days +
      " D · " +
      date
        .toLocaleDateString(locale, { weekday: "short" })
        .toLocaleUpperCase(locale)
    );
  return date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  });
}
export function initialWake(now: number, until?: number) {
  if (until && until > now) return new Date(until);
  const date = new Date(now);
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return date;
}
