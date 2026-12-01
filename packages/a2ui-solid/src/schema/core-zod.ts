import type { ComponentApi } from "../types";
import { record } from "./standard";

// web_core supplies Zod v3 schemas, which may come from a different module instance.
export function isCoreZodSchema(value: unknown): value is ComponentApi["schema"] {
  return record(value) && typeof value.safeParse === "function" && record(value._def);
}

export function zodFieldDefaults(schema: unknown): Record<string, unknown> {
  if (!record(schema)) return {};
  const shape: unknown =
    typeof schema.shape === "function" ? Reflect.apply(schema.shape, schema, []) : schema.shape;
  if (!record(shape)) return {};

  const entries: [string, unknown][] = [];
  for (const [key, field] of Object.entries(shape)) {
    let current = field;
    while (record(current) && record(current._def)) {
      const definition = current._def;
      if (definition.typeName === "ZodDefault" && typeof definition.defaultValue === "function") {
        const value: unknown = Reflect.apply(definition.defaultValue, definition, []);
        entries.push([key, value]);
        break;
      }
      current = definition.innerType;
    }
  }
  return Object.fromEntries(entries);
}
