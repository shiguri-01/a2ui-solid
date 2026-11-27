import type { StandardJSONSchemaV1 } from "@standard-schema/spec";

import { type JsonSchema, jsonSchema, record } from "./standard";

const directDefinitionRef = /^#\/(\$defs|definitions)\/((?:[^/~%]|~[01])+)$/;
const referenceScopeKeywords = new Set([
  "$id",
  "$anchor",
  "$dynamicAnchor",
  "$dynamicRef",
  "$recursiveRef",
]);

function inlinePropertyRef(property: unknown, definitions: JsonSchema): unknown {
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

function assertStandalone(schema: JsonSchema, name: string): void {
  // Remaining local references would resolve against the destination catalog.
  JSON.stringify(schema, (key, value: unknown) => {
    if (typeof value !== "string") return value;

    const localRef =
      key === "$ref" && (value.startsWith("#") || /^catalog\.json(?:#|$)/.test(value));
    if (localRef || referenceScopeKeywords.has(key)) {
      throw new TypeError(
        `Standard JSON Schema for '${name}' supports standalone local definitions only via direct property $refs to self-contained schemas. Inline the unsupported reference or definition.`,
      );
    }
    return value;
  });
}

export function portableAuthoredSchema(schema: StandardJSONSchemaV1, name: string): JsonSchema {
  const { $schema: _, $defs, definitions, ...authored } = jsonSchema(schema);
  // Catalog entries cannot carry their own definition tables. Keep the inlined
  // targets as authored: regenerating them from Zod can lose constraints such as uniqueItems.
  if (($defs !== undefined || definitions !== undefined) && record(authored.properties)) {
    const tables = { $defs, definitions };
    authored.properties = Object.fromEntries(
      Object.entries(authored.properties).map(([key, property]) => [
        key,
        inlinePropertyRef(property, tables),
      ]),
    );
  }

  assertStandalone(authored, name);
  return authored;
}

export function extraPropertiesFlag(schema: JsonSchema, name: string): true | undefined {
  // Core can open these objects, but does not validate arbitrary extra properties.
  for (const keyword of ["additionalProperties", "unevaluatedProperties"] as const) {
    const extra = schema[keyword];
    if (record(extra) && Object.keys(extra).length > 0) {
      throw new TypeError(
        `Standard JSON Schema for '${name}' cannot enforce schema-valued ${keyword}; use a boolean, an empty schema, or declare the properties explicitly.`,
      );
    }
  }
  const extra = schema.unevaluatedProperties ?? schema.additionalProperties;
  if (extra === true || record(extra)) return true;
}
