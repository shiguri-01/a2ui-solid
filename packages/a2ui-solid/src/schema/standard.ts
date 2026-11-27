import { isValidUax31Identifier } from "@a2ui/web_core";
import type { StandardSchemaV1 } from "@standard-schema/spec";

import type { A2uiFieldOptions, A2uiSchemaHelpers, StandardJSONSchema } from "../types";

export type JsonSchema = Record<string, unknown>;
type Schema = StandardJSONSchema<any, any>;
type Result<T> = StandardSchemaV1.Result<T>;

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function standard(schema: unknown): Schema["~standard"] {
  const value = (schema as Schema | undefined)?.["~standard"];
  if (
    typeof value?.validate !== "function" ||
    !(
      typeof value.jsonSchema?.output === "function" ||
      typeof value.jsonSchema?.input === "function"
    )
  ) {
    throw new TypeError(
      "Expected a Standard JSON Schema with ~standard.validate and ~standard.jsonSchema.",
    );
  }
  return value;
}

export function jsonSchema(schema: Schema, mode: "input" | "output" = "output"): JsonSchema {
  const json = standard(schema).jsonSchema;
  return (json[mode] ?? json[mode === "input" ? "output" : "input"]).call(json, {
    target: "draft-2020-12",
  });
}

function schema<I, O = I>(
  json: (mode: "input" | "output") => JsonSchema,
  validate: (value: unknown) => Result<O> | Promise<Result<O>>,
): StandardJSONSchema<I, O> {
  return {
    "~standard": {
      version: 1,
      vendor: "a2ui-solid",
      validate,
      jsonSchema: { input: () => json("input"), output: () => json("output") },
    },
  };
}

export function field<T>(
  json: JsonSchema,
  test: (value: unknown) => boolean,
): StandardJSONSchema<T> {
  return schema<T>(
    () => json,
    (value) =>
      test(value)
        ? { value: value as T }
        : {
            issues: [{ message: "Value does not match the field schema." }],
          },
  );
}

export const commonRef = (name: string) => ({ $ref: "common_types.json#/$defs/" + name });
const string = (value: unknown) => typeof value === "string";
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const boolean = (value: unknown) => typeof value === "boolean";
const binding = (value: unknown) =>
  record(value) && string(value["@path"]) && Object.keys(value).length === 1;
const call = (value: unknown) =>
  record(value) &&
  string(value["@call"]) &&
  (value.catalogId === undefined || string(value.catalogId)) &&
  (value.args === undefined || record(value.args)) &&
  Object.keys(value).every((key) => ["@call", "args", "catalogId"].includes(key));
const identifier = (value: unknown): value is string =>
  typeof value === "string" && isValidUax31Identifier(value);
const checkRule = (value: unknown) =>
  record(value) &&
  (binding(value.condition) || call(value.condition)) &&
  (value.message === undefined || string(value.message)) &&
  Object.keys(value).every((key) => key === "condition" || key === "message");

function reference<T>(
  name: string,
  test: (value: unknown) => boolean,
  options?: A2uiFieldOptions,
): StandardJSONSchema<T> {
  return field({ ...commonRef(name), ...options }, test);
}

function dynamic<T>(name: string, test: (value: unknown) => boolean, options?: A2uiFieldOptions) {
  return reference<T>(name, (value) => test(value) || binding(value) || call(value), options);
}

const optionalFields = new WeakSet<Schema>();

function optional<S extends Schema>(inner: S, defaultValue?: unknown): Schema {
  const properties = standard(inner);
  const result = schema(
    (mode) => ({
      ...jsonSchema(inner, mode),
      ...(defaultValue === undefined ? {} : { default: defaultValue }),
    }),
    (value) => (value === undefined ? { value: defaultValue } : properties.validate(value)),
  );
  optionalFields.add(result);
  return result;
}

function isOptional(child: Schema) {
  if (optionalFields.has(child)) return true;
  const result = standard(child).validate(undefined);
  return !(result instanceof Promise) && !result.issues;
}

function validateObject(
  value: Record<string, unknown>,
  shape: Record<string, Schema>,
  open: boolean,
): Result<Record<string, unknown>> | Promise<Result<Record<string, unknown>>> {
  const entries = new Map(open ? Object.entries(value) : []);
  const issues: StandardSchemaV1.Issue[] = [];
  const pending: Promise<void>[] = [];
  if (!open) {
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(shape, key)) issues.push({ message: "Unknown property.", path: [key] });
    }
  }
  for (const [key, child] of Object.entries(shape)) {
    const accept = (result: Result<unknown>) => {
      if (result.issues) {
        for (const issue of result.issues)
          issues.push({ ...issue, path: [key, ...(issue.path ?? [])] });
      } else if (result.value !== undefined || Object.hasOwn(value, key)) {
        entries.set(key, result.value);
      }
    };
    const result = standard(child).validate(Object.hasOwn(value, key) ? value[key] : undefined);
    if (result instanceof Promise) pending.push(result.then(accept));
    else accept(result);
  }
  const finish = () => (issues.length ? { issues } : { value: Object.fromEntries(entries) });
  return pending.length ? Promise.all(pending).then(finish) : finish();
}

export const a2ui: A2uiSchemaHelpers = {
  dynamicString: (options) => dynamic("DynamicString", string, options),
  dynamicNumber: (options) => dynamic("DynamicNumber", number, options),
  dynamicBoolean: (options) => dynamic("DynamicBoolean", boolean, options),
  dynamicStringList: (options) =>
    dynamic("DynamicStringList", (value) => Array.isArray(value) && value.every(string), options),
  dynamicValue: (options) =>
    dynamic(
      "DynamicValue",
      (value) =>
        string(value) ||
        number(value) ||
        boolean(value) ||
        Array.isArray(value) ||
        (record(value) && !Object.hasOwn(value, "@path") && !Object.hasOwn(value, "@call")),
      options,
    ),
  child: (options) =>
    reference("Child", identifier, options) as ReturnType<A2uiSchemaHelpers["child"]>,
  childList: (options) =>
    reference(
      "ChildList",
      (value) =>
        Array.isArray(value)
          ? value.every(identifier)
          : record(value) &&
            identifier(value.componentId) &&
            string(value.path) &&
            Object.keys(value).length === 2,
      options,
    ) as ReturnType<A2uiSchemaHelpers["childList"]>,
  action: (options) =>
    reference(
      "Action",
      (value) => {
        if (!record(value) || Object.keys(value).length !== 1) return false;
        if (Object.hasOwn(value, "functionCall")) return call(value.functionCall);
        const event = value.event;
        return (
          record(event) &&
          identifier(event.name) &&
          (event.userMessage === undefined ||
            string(event.userMessage) ||
            binding(event.userMessage) ||
            call(event.userMessage)) &&
          (event.context === undefined || record(event.context)) &&
          Object.keys(event).every((key) => ["name", "userMessage", "context"].includes(key))
        );
      },
      options,
    ),
  checks: (options) =>
    field(
      { type: "array", items: commonRef("CheckRule"), ...options },
      (value) => Array.isArray(value) && value.every(checkRule),
    ) as ReturnType<A2uiSchemaHelpers["checks"]>,
  weight: (options) =>
    field(
      { type: "number", minimum: 0, ...options },
      (value) => typeof value === "number" && Number.isFinite(value) && value >= 0,
    ),
  optional,
  object: (shape, options) => {
    const fields = Object.entries(shape);
    const open = options?.allowAdditionalProperties ?? false;
    return schema(
      (mode) => ({
        type: "object",
        properties: Object.fromEntries(
          fields.map(([key, child]) => [key, jsonSchema(child, mode)]),
        ),
        required: fields.filter(([, child]) => !isOptional(child)).map(([key]) => key),
        additionalProperties: open,
        ...(options?.description === undefined ? {} : { description: options.description }),
      }),
      (value) =>
        record(value)
          ? (validateObject(value, shape, open) as never)
          : { issues: [{ message: "Expected an object." }] },
    );
  },
};
