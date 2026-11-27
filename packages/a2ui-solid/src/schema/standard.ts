import type { StandardJSONSchemaV1, StandardSchemaV1 } from "@standard-schema/spec";

import type { A2uiFieldOptions, A2uiSchemaHelpers } from "../types";

export type JsonSchema = Record<string, unknown>;
type Schema = StandardJSONSchemaV1<any, any>;

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function standard(schema: unknown): Schema["~standard"] {
  const std = (schema as Schema | undefined)?.["~standard"];
  const json = std?.jsonSchema;
  if (!std || typeof json?.input !== "function" || typeof json?.output !== "function") {
    throw new TypeError("Expected a Standard JSON Schema with ~standard.jsonSchema.");
  }
  return std;
}

export function jsonSchema(schema: Schema, mode: "input" | "output" = "output"): JsonSchema {
  const json = standard(schema).jsonSchema;
  return json[mode]({ target: "draft-2020-12" });
}

function makeSchema<I, O = I>(
  toJson: (mode: "input" | "output") => JsonSchema,
): StandardJSONSchemaV1<I, O> {
  return {
    "~standard": {
      version: 1,
      vendor: "a2ui-solid",
      jsonSchema: { input: () => toJson("input"), output: () => toJson("output") },
    },
  };
}

export const commonRef = (name: string): JsonSchema => ({
  $ref: `common_types.json#/$defs/${name}`,
});

const ref = <I, O = I>(name: string, options?: A2uiFieldOptions) =>
  makeSchema<I, O>(() => ({ ...commonRef(name), ...options }));

const optionalFields = new WeakSet<object>();

function optional<S extends Schema>(inner: S, defaultValue?: unknown): Schema {
  standard(inner);
  const wrapped = makeSchema((mode) => ({
    ...jsonSchema(inner, mode),
    ...(defaultValue === undefined ? {} : { default: defaultValue }),
  }));
  optionalFields.add(wrapped);
  return wrapped;
}

function isOptional(child: Schema): boolean {
  if (optionalFields.has(child)) return true;
  const { validate } = standard(child) as Partial<StandardSchemaV1.Props<unknown, unknown>>;
  const res = typeof validate === "function" ? validate(undefined) : undefined;
  return Boolean(res && !(res instanceof Promise) && !res.issues);
}

export const a2ui: A2uiSchemaHelpers = {
  dynamicString: (options) => ref("DynamicString", options),
  dynamicNumber: (options) => ref("DynamicNumber", options),
  dynamicBoolean: (options) => ref("DynamicBoolean", options),
  dynamicStringList: (options) => ref("DynamicStringList", options),
  dynamicValue: (options) => ref("DynamicValue", options),
  child: (options) => ref("Child", options),
  childList: (options) => ref("ChildList", options),
  action: (options) => ref("Action", options),
  checks: (options) =>
    makeSchema(() => ({ type: "array", items: commonRef("CheckRule"), ...options })),
  weight: (options) => makeSchema(() => ({ type: "number", minimum: 0, ...options })),
  optional,
  object: (shape, options) => {
    const entries = Object.entries(shape);
    for (const [, child] of entries) standard(child);
    return makeSchema((mode) => ({
      type: "object",
      properties: Object.fromEntries(entries.map(([k, child]) => [k, jsonSchema(child, mode)])),
      required: entries.filter(([, child]) => !isOptional(child)).map(([k]) => k),
      additionalProperties: options?.allowAdditionalProperties ?? false,
      ...(options?.description === undefined ? {} : { description: options.description }),
    }));
  },
};
