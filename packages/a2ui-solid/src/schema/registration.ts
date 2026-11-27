import {
  Catalog,
  type ComponentApi,
  createFunctionImplementation as implementCoreFunction,
  type FunctionApi,
  type FunctionImplementation,
  JsonComponentApi,
  JsonFunctionApi,
} from "@a2ui/web_core";
import type { StandardJSONSchemaV1 } from "@standard-schema/spec";
import type { Component } from "solid-js";

import type {
  A2uiCoreSignal,
  DataContext,
  InferA2uiReturnType,
  ResolveSolidFunctionArgs,
  ResolveSolidProps,
  SolidComponentImplementation,
  StandardComponentDefinition,
  StandardFunctionDefinition,
} from "../types";
import { commonRef, type JsonSchema, jsonSchema, record } from "./standard";

type Schema = StandardJSONSchemaV1<any, any>;
type ZodSchema = ComponentApi["schema"];

const envelopeKeys = new Set([
  "id",
  "component",
  "@accessibility",
  "@metadata",
  "@catalogId",
  "@checks",
]);

function isCoreSchema(schema: unknown): schema is ZodSchema {
  return record(schema) && typeof schema.safeParse === "function" && record(schema._def);
}

function portableAuthoredSchema(schema: Schema, name: string): JsonSchema {
  const { $schema: _, $defs, definitions, ...authored } = jsonSchema(schema);
  // A standalone entry cannot carry catalog-root definitions. Inline pure refs
  // in direct properties; keep the targets as authored rather than regenerating
  // their JSON from Zod (which can lose refinements such as uniqueItems).
  if (($defs !== undefined || definitions !== undefined) && record(authored.properties)) {
    authored.properties = Object.fromEntries(
      Object.entries(authored.properties).map(([key, property]) => {
        const ref =
          record(property) && Object.keys(property).length === 1 ? property.$ref : undefined;
        const pointer =
          typeof ref === "string" && /^#\/(\$defs|definitions)\/((?:[^/~%]|~[01])+)$/.exec(ref);
        if (pointer) {
          const defs = pointer[1] === "$defs" ? $defs : definitions;
          const target = pointer[2]!.replaceAll("~1", "/").replaceAll("~0", "~");
          if (record(defs) && Object.hasOwn(defs, target) && record(defs[target])) {
            return [key, defs[target]];
          }
        }
        return [key, property];
      }),
    );
  }

  // Anything still depending on local reference resolution would bind in the
  // destination catalog. Audit without modifying nested schemas or annotations.
  JSON.stringify(authored, (key, value: unknown) => {
    if (typeof value !== "string") return value;
    if (
      (key === "$ref" && (value.startsWith("#") || /^catalog\.json(?:#|$)/.test(value))) ||
      key === "$id" ||
      key === "$anchor" ||
      key === "$dynamicAnchor" ||
      key === "$dynamicRef" ||
      key === "$recursiveRef"
    ) {
      throw new TypeError(
        `Standard JSON Schema for '${name}' supports standalone local definitions only via direct property $refs to self-contained schemas. Inline the unsupported reference or definition.`,
      );
    }
    return value;
  });
  return authored;
}

function openClosure(schema: JsonSchema, name: string): true | undefined {
  // Core's component and function-args loaders open these objects without a catch-all validator.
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

const renderers = new WeakMap<JsonComponentApi, Component<any>>();

class JsonSolidComponent extends JsonComponentApi implements SolidComponentImplementation<any> {
  constructor(
    name: string,
    definition: JsonSchema,
    derive: () => ZodSchema,
    render: Component<any>,
  ) {
    super(name, definition, derive);
    renderers.set(this, render);
  }
  get render(): Component<any> {
    return renderers.get(this)!;
  }
}

export function createComponentImplementation<
  S extends StandardJSONSchemaV1<any, Record<string, any>>,
>(
  definition: StandardComponentDefinition<S>,
  render: Component<ResolveSolidProps<StandardJSONSchemaV1.InferOutput<S>>>,
): SolidComponentImplementation<ResolveSolidProps<StandardJSONSchemaV1.InferOutput<S>>>;
export function createComponentImplementation<P extends object>(
  component: SolidComponentImplementation<P>,
  render: Component<P>,
): SolidComponentImplementation<P>;
export function createComponentImplementation<
  P extends object = ResolveSolidProps<Record<string, unknown>>,
>(api: ComponentApi, render: Component<P>): SolidComponentImplementation<P>;
export function createComponentImplementation(
  definitionOrApi: unknown,
  render: Component<any>,
): SolidComponentImplementation<any> {
  const definition = definitionOrApi as StandardComponentDefinition<Schema>;
  const { name, schema } = definition;
  if (definitionOrApi instanceof JsonComponentApi) {
    return new JsonSolidComponent(
      name,
      definitionOrApi.jsonSchema,
      () => definitionOrApi.schema,
      render,
    );
  }
  if (isCoreSchema(schema))
    return { ...definition, schema, render } as SolidComponentImplementation<any>;

  const authored = portableAuthoredSchema(schema, name);
  const props = record(authored.properties) ? authored.properties : {};
  const checkable = Boolean(definition.checkable || Object.hasOwn(props, "@checks"));
  const ownProps = Object.fromEntries(Object.entries(props).filter(([k]) => !envelopeKeys.has(k)));
  const ownReq = Array.isArray(authored.required)
    ? authored.required.filter((k): k is string => typeof k === "string" && !envelopeKeys.has(k))
    : [];
  const allOf = [
    ...(typeof authored.$ref === "string" ? [{ $ref: authored.$ref }] : []),
    ...(Array.isArray(authored.allOf) ? authored.allOf : []),
    ...(checkable ? [commonRef("Checkable")] : []),
  ];
  const closure = openClosure(authored, name);
  const document: JsonSchema = {
    ...(typeof authored.description === "string" ? { description: authored.description } : {}),
    type: "object",
    ...(allOf.length > 0 ? { allOf } : {}),
    properties: { component: { const: name }, ...ownProps },
    required: ["component", ...ownReq],
    ...(closure !== undefined ? { unevaluatedProperties: closure } : {}),
    ...(definition.allowedParents?.length
      ? { allowedParents: [...definition.allowedParents] }
      : {}),
    ...(definition.allowedChildren?.length
      ? { allowedChildren: [...definition.allowedChildren] }
      : {}),
    ...(definition.metadata !== undefined ? { metadata: definition.metadata } : {}),
  };
  const compiled = Catalog.fromJson({
    catalogId: "urn:a2ui-solid:schema",
    protocolVersion: "1.0",
    components: { [name]: document },
  }).components.get(name) as JsonComponentApi;
  return new JsonSolidComponent(name, compiled.jsonSchema, () => compiled.schema, render);
}

export function isSolidComponentImplementation(
  value: unknown,
): value is SolidComponentImplementation<any> {
  return (
    record(value) &&
    typeof value.name === "string" &&
    "schema" in value &&
    typeof value.render === "function"
  );
}

const handlers = new WeakMap<JsonFunctionApi, FunctionImplementation["execute"]>();

class JsonSolidFunction extends JsonFunctionApi implements FunctionImplementation {
  constructor(api: JsonFunctionApi, execute: FunctionImplementation["execute"]) {
    super(api.name, api.jsonSchema, () => api.schema);
    handlers.set(this, execute);
  }
  get execute(): FunctionImplementation["execute"] {
    return handlers.get(this)!;
  }
}

export function createFunctionImplementation<
  S extends StandardJSONSchemaV1<any, Record<string, any>>,
  TReturn extends string = string,
>(
  definition: StandardFunctionDefinition<S, TReturn>,
  execute: (
    args: ResolveSolidFunctionArgs<StandardJSONSchemaV1.InferOutput<S>>,
    context: DataContext,
    abortSignal?: AbortSignal,
  ) => InferA2uiReturnType<TReturn> | A2uiCoreSignal<InferA2uiReturnType<TReturn>>,
): FunctionImplementation;
export function createFunctionImplementation<Api extends FunctionApi>(
  api: Api,
  execute: (
    args: Record<string, unknown>,
    context: DataContext,
    abortSignal?: AbortSignal,
  ) =>
    | InferA2uiReturnType<Api["returnType"]>
    | A2uiCoreSignal<InferA2uiReturnType<Api["returnType"]>>,
): FunctionImplementation;
export function createFunctionImplementation(
  definitionOrApi: unknown,
  execute: FunctionImplementation["execute"],
): FunctionImplementation {
  if (definitionOrApi instanceof JsonFunctionApi)
    return new JsonSolidFunction(definitionOrApi, execute);
  const { name, schema, ...options } = definitionOrApi as StandardFunctionDefinition<Schema>;
  if (isCoreSchema(schema)) return implementCoreFunction(definitionOrApi as FunctionApi, execute);

  const params = portableAuthoredSchema(schema, name);
  const { additionalProperties: _, ...restParams } = params;
  const args: JsonSchema = {
    ...restParams,
    type: "object",
    unevaluatedProperties: openClosure(params, name) ?? false,
  };
  const hasReqArgs = Array.isArray(args.required) && args.required.length > 0;
  const document: JsonSchema = {
    type: "object",
    ...(options.description ? { description: options.description } : {}),
    returnType: options.returnType,
    ...(options.allowedCallers ? { allowedCallers: options.allowedCallers } : {}),
    ...(options.requiresUserActivation !== undefined
      ? { requiresUserActivation: options.requiresUserActivation }
      : {}),
    properties: { "@call": { const: name }, args },
    required: hasReqArgs ? ["@call", "args"] : ["@call"],
  };
  const api = Catalog.fromJson({
    catalogId: "urn:a2ui-solid:schema",
    protocolVersion: "1.0",
    functions: { [name]: document },
  }).functions.get(name) as JsonFunctionApi;
  return new JsonSolidFunction(api, execute);
}
