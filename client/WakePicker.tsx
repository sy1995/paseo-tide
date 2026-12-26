import React, { Fragment, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import {
  dayIndex,
  dayOf,
  firstWeekday,
  initialWake,
  localStamp,
  monthGrid,
} from "../shared/schedule";

type Props = {
  colors: PluginSidebarViewProps["theme"]["colors"];
  now: number;
  until?: number;
  locale: string;
  labels: {
    pick: string;
    invalid: string;
    save: string;
    hour: string;
    minute: string;
  };
  disabled: boolean;
  onSave: (stamp: number) => void;
};
const pad = (n: number) => String(n).padStart(2, "0");
export function WakePicker({
  colors: c,
  now,
  until,
  locale,
  labels,
  disabled,
  onSave,
}: Props) {
  const [open, expand] = useState(false);
  const [initial] = useState(() => initialWake(now, until));
  const [date, choose] = useState(() => dayOf(initial));
  const [page, go] = useState(() => date.year * 12 + date.month);
  const [months, zoom] = useState(false);
  const year = Math.floor(page / 12),
    month = page % 12;
  const clock = new Intl.DateTimeFormat(locale, {
    hour: "numeric",
    minute: "2-digit",
  });
  const h12 = clock.resolvedOptions().hour12;
  const [pm, half] = useState(initial.getHours() >= 12);
  const [hh, hours] = useState(() =>
    pad(h12 ? initial.getHours() % 12 || 12 : initial.getHours()),
  );
  const [mm, minutes] = useState(() => pad(initial.getMinutes()));
  const clockHour = h12 ? (Number(hh) % 12) + (pm ? 12 : 0) : Number(hh);
  const validHour = hh !== "" && (h12 ? +hh >= 1 && +hh <= 12 : +hh <= 23);
  const stamp = validHour && mm !== "" ? localStamp(date, clockHour, +mm) : NaN;
  const valid = stamp > now && !months;
  function turnPage(target: number) {
    go(target);
    const year = Math.floor(target / 12),
      month = target % 12;
    choose({
      year,
      month,
      day: Math.min(date.day, new Date(year, month + 1, 0).getDate()),
    });
  }
  const today = dayOf(new Date(now)),
    start = firstWeekday(locale);
  const monthNames = new Intl.DateTimeFormat(locale, {
    month: "short",
    calendar: "gregory",
  });
  const weekdayNames = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const full = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    calendar: "gregory",
  });
  const preview = full.format(new Date(date.year, date.month, date.day, 12));
  const monthLabel = months
    ? String(year)
    : new Date(year, month, 1).toLocaleDateString(locale, {
        month: "long",
        year: "numeric",
        calendar: "gregory",
      });
  const arrow = (back: boolean) => {
    const dest = page + (back ? -1 : 1) * (months ? 12 : 1);
    const off = months
      ? Math.floor(dest / 12) < today.year
      : dest < today.year * 12 + today.month;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          (back ? "‹ " : "› ") +
          (months
            ? Math.floor(dest / 12)
            : new Date(Math.floor(dest / 12), dest % 12, 1).toLocaleDateString(
                locale,
                { month: "long", year: "numeric", calendar: "gregory" },
              ))
        }
        disabled={off}
        onPress={() => turnPage(dest)}
        style={{ padding: 8, opacity: off ? 0.3 : 1 }}
      >
        <Icon
          name={back ? "ChevronLeft" : "ChevronRight"}
          color={c.foreground}
          size={16}
        />
      </Pressable>
    );
  };
  function field(isHour: boolean) {
    const value = isHour ? hh : mm,
      set = isHour ? hours : minutes;
    const label = isHour ? labels.hour : labels.minute;
    const step = (up: boolean) => {
      const increment = up ? 1 : -1;
      if (isHour) {
        const next = (clockHour + increment + 24) % 24;
        half(next >= 12);
        hours(pad(h12 ? next % 12 || 12 : next));
      } else minutes(pad((Number(mm) + increment + 60) % 60));
    };
    return (
      <View style={{ alignItems: "center", width: 48 }}>
        {[true, false].map((up) => (
          <Fragment key={String(up)}>
            {!up ? (
              <TextInput
                accessibilityLabel={label}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
                value={value}
                onChangeText={(text) => {
                  const input = text.replace(/[٠-٩]/g, (d) =>
                    String(d.charCodeAt(0) - 1632),
                  );
                  if (/^\d{0,2}$/.test(input)) set(input);
                }}
                onBlur={() => {
                  if (value) set(pad(+value));
                }}
                style={{
                  backgroundColor: c.surface2,
                  color: c.foreground,
                  borderRadius: 6,
                  width: 44,
                  height: 32,
                  fontSize: 16,
                  textAlign: "center",
                  fontVariant: ["tabular-nums"],
                }}
              />
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label + (up ? " +" : " −")}
              style={{ paddingVertical: 6, paddingHorizontal: 14 }}
              onPress={() => step(up)}
            >
              <Icon
                name={up ? "ChevronUp" : "ChevronDown"}
                color={c.foregroundMuted}
                size={15}
              />
            </Pressable>
          </Fragment>
        ))}
      </View>
    );
  }
  return (
    <View style={{ marginTop: 5, borderTopWidth: 1, borderColor: c.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={labels.pick}
        accessibilityState={{ expanded: open }}
        onPress={() => expand((v) => !v)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingHorizontal: 7,
          minHeight: 39,
        }}
      >
        <Icon name="CalendarClock" size={15} color={c.accent} />
        <Text style={{ flex: 1, fontSize: 13, color: c.foreground }}>
          {open ? preview : labels.pick}
        </Text>
        {!open && until && until > now ? (
          <Text style={{ fontSize: 11, color: c.foregroundMuted }}>
            {clock.format(until)}
          </Text>
        ) : null}
        <Icon
          name={open ? "ChevronUp" : "ChevronDown"}
          color={c.foregroundMuted}
          size={14}
        />
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 4, paddingBottom: 5 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            {arrow(true)}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={monthLabel}
              onPress={() => zoom(!months)}
              style={{ flex: 1, paddingVertical: 7 }}
            >
              <Text
                style={{
                  textAlign: "center",
                  fontWeight: "600",
                  fontSize: 14,
                  color: c.foreground,
                }}
              >
                {monthLabel}
              </Text>
            </Pressable>
            {arrow(false)}
          </View>
          {months ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {Array.from({ length: 12 }, (_, n) => {
                const offset = year * 12 + n,
                  off = offset < today.year * 12 + today.month;
                const title = monthNames.format(new Date(year, n, 1));
                return (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    accessibilityLabel={title}
                    disabled={off}
                    onPress={() => {
                      turnPage(offset);
                      zoom(false);
                    }}
                    style={{
                      width: "33.33%",
                      paddingVertical: 14,
                      opacity: off ? 0.32 : 1,
                    }}
                  >
                    <Text
                      style={{
                        textAlign: "center",
                        fontSize: 13,
                        color: month === n ? c.accent : c.foreground,
                      }}
                    >
                      {title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View>
              <View style={{ flexDirection: "row" }}>
                {Array.from({ length: 7 }, (_, n) => (
                  <Text
                    key={n}
                    numberOfLines={1}
                    style={{
                      flex: 1,
                      fontSize: 10,
                      textAlign: "center",
                      color: c.foregroundMuted,
                      paddingVertical: 4,
                    }}
                  >
                    {weekdayNames
                      .format(new Date(2023, 0, 1 + start + n, 12))
                      .toLocaleUpperCase(locale)}
                  </Text>
                ))}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {monthGrid(year, month, start).map((day, i) => {
                  if (!day)
                    return <View key={i} style={{ width: "14.285%" }} />;
                  const d = { year, month, day },
                    idx = dayIndex(d),
                    isToday = idx === dayIndex(today),
                    past = idx < dayIndex(today),
                    on = idx === dayIndex(date);
                  return (
                    <Pressable
                      key={i}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: past, selected: on }}
                      accessibilityLabel={full.format(
                        new Date(year, month, day, 12),
                      )}
                      disabled={past}
                      onPress={() => choose(d)}
                      style={{
                        width: "14.285%",
                        height: 32,
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: past ? 0.3 : 1,
                      }}
                    >
                      <Text
                        style={{
                          fontVariant: ["tabular-nums"],
                          textAlign: "center",
                          lineHeight: 28,
                          fontSize: 13,
                          width: 28,
                          borderRadius: 14,
                          overflow: "hidden",
                          backgroundColor: on ? c.accent : "transparent",
                          fontWeight: on || isToday ? "700" : "400",
                          color: on
                            ? c.accentForeground
                            : isToday
                              ? c.accent
                              : c.foreground,
                        }}
                      >
                        {day.toLocaleString(locale)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
            }}
          >
            {field(true)}
            <Text style={{ fontWeight: "600", color: c.foreground }}>:</Text>
            {field(false)}
            {h12 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => half(!pm)}
                style={{
                  padding: 8,
                  backgroundColor: c.surface2,
                  borderRadius: 6,
                }}
              >
                <Text style={{ color: c.foreground, fontSize: 12 }}>
                  {clock
                    .formatToParts(new Date(2024, 0, 1, pm ? 14 : 2))
                    .find((x) => x.type === "dayPeriod")?.value ??
                    (pm ? "PM" : "AM")}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {!months && !valid ? (
            <Text
              style={{ color: c.statusWarning, fontSize: 12, paddingBottom: 6 }}
            >
              {labels.invalid}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={labels.save}
            disabled={disabled || !valid}
            onPress={() => {
              if (valid && !disabled && stamp > Date.now()) onSave(stamp);
            }}
            style={{
              opacity: disabled || !valid ? 0.45 : 1,
              backgroundColor: c.accent,
              borderRadius: 7,
              padding: 9,
            }}
          >
            <Text
              style={{
                textAlign: "center",
                fontWeight: "600",
                fontSize: 13,
                color: c.accentForeground,
              }}
            >
              {valid ? labels.save + " · " + clock.format(stamp) : labels.save}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
