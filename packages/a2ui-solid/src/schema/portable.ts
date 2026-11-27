import type { StandardJSONSchemaV1 } from "@standard-schema/spec";

import { type JsonSchema, jsonSchema, record } from "./standard";

const directDefinitionRef = /^#\/(\$defs|definitions)\/((?:[^/~%]|~[01])+)$/;
const referenceScopeKeywords = ["$id", "$anchor", "$dynamicAnchor", "$dynamicRef", "$recursiveRef"];

function inlineAuthoredPropertyRef(property: unknown, definitions: JsonSchema): unknown {
  if (!record(property) || Object.keys(property).length !== 1) return property;
  if (typeof property.$ref !== "string") return property;

  const pointer = directDefinitionRef.exec(property.$ref);
  if (!pointer) return property;

  const table = definitions[pointer[1]!];
  const key = pointer[2]!.replaceAll("~1", "/").replaceAll("~0", "~");
  if (!record(table) || !Object.hasOwn(table, key)) return property;

  const target = table[key];
  return record(target) ? target : property;
}

function assertStandalone(schema: unknown, name: string): void {
  if (!record(schema)) return;
  const ref = schema.$ref;
  if (
    (typeof ref === "string" && (ref.startsWith("#") || /^catalog\.json(?:#|$)/.test(ref))) ||
    referenceScopeKeywords.some((keyword) => Object.hasOwn(schema, keyword))
  ) {
    throw new TypeError(
      `Standard JSON Schema for '${name}' supports standalone local definitions only via direct property $refs to self-contained schemas. Inline the unsupported reference or definition.`,
    );
  }

  for (const keyword of [
    "properties",
    "patternProperties",
    "dependentSchemas",
    "$defs",
    "definitions",
    "dependencies",
  ]) {
    const schemas = schema[keyword];
    if (record(schemas)) {
      for (const child of Object.values(schemas)) assertStandalone(child, name);
    }
  }
  for (const keyword of [
    "allOf",
    "anyOf",
    "oneOf",
    "prefixItems",
    "items",
    "contains",
    "additionalItems",
    "additionalProperties",
    "unevaluatedProperties",
    "unevaluatedItems",
    "propertyNames",
    "not",
    "if",
    "then",
    "else",
    "contentSchema",
  ]) {
    const child = schema[keyword];
    if (Array.isArray(child)) {
      for (const item of child) assertStandalone(item, name);
    } else {
      assertStandalone(child, name);
    }
  }
}

export function portableAuthoredSchema(schema: StandardJSONSchemaV1, name: string): JsonSchema {
  const { $schema: _, $defs, definitions, ...authored } = jsonSchema(schema);
  if (($defs !== undefined || definitions !== undefined) && record(authored.properties)) {
    const tables = { $defs, definitions };
    authored.properties = Object.fromEntries(
      Object.entries(authored.properties).map(([key, property]) => [
        key,
        inlineAuthoredPropertyRef(property, tables),
      ]),
    );
  }

  assertStandalone(authored, name);
  return authored;
}

export function extraPropertiesFlag(schema: JsonSchema, name: string): true | undefined {
  let open: boolean | undefined;
  for (const keyword of ["additionalProperties", "unevaluatedProperties"] as const) {
    const extra = schema[keyword];
    if (record(extra) && Object.keys(extra).length > 0) {
      throw new TypeError(
        `Standard JSON Schema for '${name}' cannot enforce schema-valued ${keyword}; use a boolean, an empty schema, or declare the properties explicitly.`,
      );
    }
    if (typeof extra !== "boolean" && !record(extra)) continue;
    const allowsExtra = extra !== false;
    if (open !== undefined && open !== allowsExtra) {
      throw new TypeError(
        `Standard JSON Schema for '${name}' cannot combine conflicting additionalProperties and unevaluatedProperties policies.`,
      );
    }
    open = allowsExtra;
  }
  return open || undefined;
}
