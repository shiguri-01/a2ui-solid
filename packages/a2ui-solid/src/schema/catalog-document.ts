import type { StandardJSONSchemaV1 } from "@standard-schema/spec";

import type { StandardComponentDefinition, StandardFunctionDefinition } from "../types";
import { allowsAdditionalProperties, readSchemaForCatalog } from "./portable";
import { commonRef, type JsonSchema, record } from "./standard";

type Schema = StandardJSONSchemaV1;

type ObjectSchemaDocument = JsonSchema & {
  type: "object";
  properties: Record<string, unknown>;
  required: string[];
};

const reservedComponentFields = new Set([
  "id",
  "component",
  "@accessibility",
  "@metadata",
  "@catalogId",
  "@checks",
]);

function isUnknownArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

export function assertSupportedComponentKeywords(name: string, schema: JsonSchema): void {
  for (const keyword of ["anyOf", "oneOf"]) {
    if (Object.hasOwn(schema, keyword)) {
      throw new TypeError(
        `A2UI v1.0 does not allow ${keyword} at the root of component '${name}'. Put the union in a property schema.`,
      );
    }
  }
  if (Object.hasOwn(schema, "patternProperties")) {
    throw new TypeError(
      `web_core does not enforce patternProperties at the root of component '${name}'. Use a named object property with its own patternProperties.`,
    );
  }
}

export function componentDocument(
  definition: StandardComponentDefinition<Schema>,
): ObjectSchemaDocument {
  const { name, schema, checkable, allowedParents, allowedChildren, metadata } = definition;
  const authored = readSchemaForCatalog(schema, name);
  assertSupportedComponentKeywords(name, authored);

  const declaredProperties = record(authored.properties) ? authored.properties : {};
  const properties = Object.fromEntries(
    Object.entries(declaredProperties).filter(([key]) => !reservedComponentFields.has(key)),
  );
  const required = isUnknownArray(authored.required)
    ? authored.required.filter(
        (key): key is string => typeof key === "string" && !reservedComponentFields.has(key),
      )
    : [];

  const allOf: unknown[] = [];
  if (typeof authored.$ref === "string") allOf.push({ $ref: authored.$ref });
  if (isUnknownArray(authored.allOf)) allOf.push(...authored.allOf);
  if (checkable || Object.hasOwn(declaredProperties, "@checks")) {
    allOf.push(commonRef("Checkable"));
  }

  return {
    type: "object",
    properties: { component: { const: name }, ...properties },
    required: ["component", ...required],
    // Omit this keyword to let web_core apply its component default.
    ...(allowsAdditionalProperties(authored, name) ? { unevaluatedProperties: true } : {}),
    ...(allOf.length ? { allOf } : {}),
    ...(typeof authored.description === "string" ? { description: authored.description } : {}),
    ...(allowedParents?.length ? { allowedParents: [...allowedParents] } : {}),
    ...(allowedChildren?.length ? { allowedChildren: [...allowedChildren] } : {}),
    ...(metadata !== undefined ? { metadata } : {}),
  };
}

export function functionDocument(
  definition: StandardFunctionDefinition<Schema>,
): ObjectSchemaDocument {
  const { name, schema, description, returnType, allowedCallers, requiresUserActivation } =
    definition;
  const authored = readSchemaForCatalog(schema, name);

  const { additionalProperties: _, ...argumentSchema } = authored;
  const args = {
    ...argumentSchema,
    type: "object",
    unevaluatedProperties: allowsAdditionalProperties(authored, name),
  };
  const requiresArgs = isUnknownArray(authored.required) && authored.required.length > 0;

  return {
    type: "object",
    ...(description ? { description } : {}),
    returnType,
    ...(allowedCallers ? { allowedCallers } : {}),
    ...(requiresUserActivation !== undefined ? { requiresUserActivation } : {}),
    properties: { "@call": { const: name }, args },
    required: requiresArgs ? ["@call", "args"] : ["@call"],
  };
}
