import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
export const marks = z.record(
  z.string(),
  z.object({
    pin: z.boolean().optional(),
    settled: z.number().optional(),
    lastSettled: z.number().optional(),
    until: z.number().optional(),
    woke: z.number().optional(),
    ready: z.number().optional(),
  }),
);
export const feed = defineSubscription({
  name: "tide.marks",
  input: z.object({}),
  event: z.object({ marks, hostId:z.string().optional() }),
});
export const edit = defineRpc({
  name: "tide.edit",
  input: z.object({
    id: z.string().min(1).max(512),
    op: z.enum(["settle", "later", "wake", "pin", "unpin"]),
    until: z.number().optional(),
  }),
  output: z.object({ ok: z.boolean() }),
});
export const titleMode = defineRpc({
  name: "tide.titlemode",
  input: z.object({
    id: z
      .string()
      .regex(/^[-\w]+$/)
      .max(256),
    lock: z.boolean(),
  }),
  output: z.object({ ok: z.boolean() }),
});
