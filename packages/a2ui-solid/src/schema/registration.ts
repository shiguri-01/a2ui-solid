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
import { extraPropertiesFlag, portableAuthoredSchema } from "./portable";
import { commonRef, type JsonSchema, record } from "./standard";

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

  const compiled = Catalog.fromJson({
    catalogId: "urn:a2ui-solid:schema",
    protocolVersion: "1.0",
    components: { [name]: componentDocument(definition) },
  }).components.get(name) as JsonComponentApi;
  return new JsonSolidComponent(name, compiled.jsonSchema, () => compiled.schema, render);
}

function componentDocument(definition: StandardComponentDefinition<Schema>): JsonSchema {
  const { name, schema, allowedParents, allowedChildren, metadata } = definition;
  const authored = portableAuthoredSchema(schema, name);
  const properties = record(authored.properties) ? authored.properties : {};
  const ownProperties = Object.fromEntries(
    Object.entries(properties).filter(([key]) => !envelopeKeys.has(key)),
  );
  const ownRequired = Array.isArray(authored.required)
    ? authored.required.filter((key) => typeof key === "string" && !envelopeKeys.has(key))
    : [];

  const allOf: unknown[] = [];
  if (typeof authored.$ref === "string") allOf.push({ $ref: authored.$ref });
  if (Array.isArray(authored.allOf)) allOf.push(...authored.allOf);
  if (definition.checkable || Object.hasOwn(properties, "@checks")) {
    allOf.push(commonRef("Checkable"));
  }

  const document: JsonSchema = {
    type: "object",
    properties: { component: { const: name }, ...ownProperties },
    required: ["component", ...ownRequired],
  };
  if (extraPropertiesFlag(authored, name)) document.unevaluatedProperties = true;
  if (allOf.length > 0) document.allOf = allOf;
  if (typeof authored.description === "string") document.description = authored.description;
  if (allowedParents?.length) document.allowedParents = [...allowedParents];
  if (allowedChildren?.length) document.allowedChildren = [...allowedChildren];
  if (metadata !== undefined) document.metadata = metadata;
  return document;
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
    unevaluatedProperties: extraPropertiesFlag(params, name) ?? false,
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
