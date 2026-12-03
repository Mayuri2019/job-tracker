import { expect, test } from "@playwright/test";
import { z } from "zod";
import { PrepContentSchema } from "../lib/prep/schema";

// Mirrors the OpenAI strict-mode rules enforced in lib/ai.ts
function check(node: unknown, path = "$"): string[] {
  if (Array.isArray(node)) return node.flatMap((n, i) => check(n, `${path}[${i}]`));
  if (!node || typeof node !== "object") return [];
  const o = node as Record<string, unknown>;
  const errs: string[] = [];
  if (o.type === "object") {
    const keys = Object.keys((o.properties as object) ?? {});
    const req = (o.required as string[]) ?? [];
    if (keys.some((k) => !req.includes(k))) errs.push(`${path}: not all properties required`);
  }
  for (const [k, v] of Object.entries(o)) errs.push(...check(v, `${path}.${k}`));
  return errs;
}

test("prep schema converts to JSON schema with every property required", () => {
  const schema = z.toJSONSchema(PrepContentSchema);
  expect(check(schema)).toEqual([]);
  expect(JSON.stringify(schema)).toContain('"null"'); // nullable sourceUrl is representable
});
