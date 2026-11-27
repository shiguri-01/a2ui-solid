import {
  Catalog,
  JsonComponentApi,
  JsonFunctionApi,
  createFunctionImplementation as implementCoreFunction,
  type ComponentApi,
  type FunctionApi,
  type FunctionImplementation,
  type InferredComponentApiSchemaType,
} from "@a2ui/web_core";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { Component } from "solid-js";

import { commonRef, jsonSchema, record, standard, type JsonSchema } from "./schema";
import type {
  A2uiCoreSignal,
  DataContext,
  InferA2uiReturnType,
  ResolveSolidFunctionArgs,
  ResolveSolidProps,
  SolidComponentImplementation,
  StandardComponentDefinition,
  StandardFunctionDefinition,
  StandardJSONSchema,
} from "./types";

type Schema = StandardJSONSchema<any, any>;
type ZodSchema = ComponentApi["schema"];
type CoreObjectSchema = ZodSchema & {
  shape: Record<string, ZodSchema>;
  omit(keys: Record<string, true>): CoreObjectSchema;
  catchall(schema: ZodSchema): ZodSchema;
};
const envelopeKeys = new Set(["@accessibility", "@metadata", "@catalogId", "@checks"]);

function isCoreSchema(schema: unknown): schema is ZodSchema {
  return record(schema) && typeof schema.safeParse === "function" && record(schema._def);
}

function withStandardValidation(
  base: ZodSchema,
  authored: Schema,
  json: JsonSchema,
  component = false,
): ZodSchema {
  const declared = record(json.properties) ? json.properties : {};
  return base.superRefine((value: unknown, context) => {
    const input =
      component && record(value)
        ? Object.fromEntries(
            Object.entries(value).filter(
              ([key]) => !envelopeKeys.has(key) || Object.hasOwn(declared, key),
            ),
          )
        : value;
    const result = standard(authored).validate(input);
    if (result instanceof Promise) {
      void result.catch(() => undefined);
      context.addIssue({
        code: "custom",
        message: "A2UI requires synchronous Standard Schema wire validation.",
      });
      return;
    }
    for (const issue of result.issues ?? []) {
      const path =
        issue.path?.map((segment) => (typeof segment === "object" ? segment.key : segment)) ?? [];
      if (isDynamicIssue(input, json, path)) continue;
      context.addIssue({
        code: "custom",
        message: issue.message,
        path: path.filter((key): key is string | number => typeof key !== "symbol"),
      });
    }
  });
}

function isDynamicIssue(value: unknown, json: unknown, path: readonly PropertyKey[]): boolean {
  if (!record(json)) return false;
  if (
    record(value) &&
    (typeof value["@path"] === "string" || typeof value["@call"] === "string") &&
    typeof json.$ref === "string" &&
    /\/Dynamic\w+$/.test(json.$ref)
  )
    return true;
  const [key, ...rest] = path;
  if (key === undefined) return false;
  if (typeof key === "number" && Array.isArray(value))
    return isDynamicIssue(value[key], json.items, rest);
  if (typeof key === "string" && record(value) && record(json.properties)) {
    return isDynamicIssue(value[key], json.properties[key], rest);
  }
  return false;
}

const renderers = new WeakMap<JsonComponentApi, Component<any>>();

// The core freezes JSON entries and associates their authored definitions by
// object identity. A prototype getter adds a renderer without copying the entry.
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
  S extends StandardJSONSchema<any, Record<string, any>>,
>(
  definition: StandardComponentDefinition<S>,
  render: Component<ResolveSolidProps<StandardSchemaV1.InferOutput<S>>>,
): SolidComponentImplementation<ResolveSolidProps<StandardSchemaV1.InferOutput<S>>>;
export function createComponentImplementation<Api extends ComponentApi>(
  api: Api,
  render: Component<ResolveSolidProps<InferredComponentApiSchemaType<Api>>>,
): SolidComponentImplementation<ResolveSolidProps<InferredComponentApiSchemaType<Api>>>;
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

  const authored = jsonSchema(schema);
  const properties = record(authored.properties) ? authored.properties : {};
  const checkable = definition.checkable || Object.hasOwn(properties, "@checks");
  const required = Array.isArray(authored.required) ? authored.required : [];
  const document = {
    ...authored,
    type: "object",
    properties: {
      ...properties,
      id: commonRef("ComponentId"),
      component: { const: name },
      "@accessibility": commonRef("AccessibilityAttributes"),
      "@metadata": commonRef("ComponentCommon/properties/@metadata"),
      "@catalogId": commonRef("ComponentCommon/properties/@catalogId"),
      ...(checkable ? { "@checks": commonRef("Checkable#/properties/@checks") } : {}),
    },
    required: [...new Set(["id", "component", ...required])],
    additionalProperties: authored.additionalProperties ?? false,
    ...(definition.allowedParents && { allowedParents: [...definition.allowedParents] }),
    ...(definition.allowedChildren && { allowedChildren: [...definition.allowedChildren] }),
    ...(definition.metadata && { metadata: definition.metadata }),
  };
  // Use the core's canonical check schema for both envelope validation and binding.
  const runtimeProperties: JsonSchema = Object.fromEntries(
    Object.entries(document.properties).filter(([key]) => !envelopeKeys.has(key)),
  );
  const extraSchema = record(authored.additionalProperties)
    ? authored.additionalProperties
    : undefined;
  // The core component loader opens the object for an additionalProperties
  // schema. Compile the extra-value schema as a field and install it as a catchall.
  let extraKey = "a2uiAdditionalProperty";
  if (extraSchema) {
    while (Object.hasOwn(runtimeProperties, extraKey)) extraKey += "_";
    runtimeProperties[extraKey] = extraSchema;
  }
  const runtimeDocument = {
    ...document,
    properties: runtimeProperties,
    allOf: [
      ...(Array.isArray(authored.allOf) ? authored.allOf : []),
      { $ref: commonRef("ComponentCommon").$ref },
      ...(checkable ? [commonRef("Checkable")] : []),
    ],
  };
  const compiled = Catalog.fromJson({
    catalogId: "urn:a2ui-solid:schema",
    protocolVersion: "1.0",
    $defs: authored.$defs,
    components: { [name]: runtimeDocument },
  }).components.get(name)!;
  return new JsonSolidComponent(
    name,
    document,
    () => {
      const compiledObject = compiled.schema as CoreObjectSchema;
      const base = extraSchema
        ? compiledObject.omit({ [extraKey]: true }).catchall(compiledObject.shape[extraKey]!)
        : compiledObject;
      return withStandardValidation(base, schema, authored, true);
    },
    render,
  );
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
  constructor(
    api: JsonFunctionApi,
    execute: FunctionImplementation["execute"],
    derive = () => api.schema,
  ) {
    super(api.name, api.jsonSchema, derive);
    handlers.set(this, execute);
  }

  get execute(): FunctionImplementation["execute"] {
    return handlers.get(this)!;
  }
}

export function createFunctionImplementation<
  S extends StandardJSONSchema<any, Record<string, any>>,
  TReturn extends string = string,
>(
  definition: StandardFunctionDefinition<S, TReturn>,
  execute: (
    args: ResolveSolidFunctionArgs<StandardSchemaV1.InferOutput<S>>,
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
  const definition = definitionOrApi as StandardFunctionDefinition<Schema>;
  const { name, schema, ...options } = definition;
  if (isCoreSchema(schema)) return implementCoreFunction(definitionOrApi as FunctionApi, execute);
  const parameters = jsonSchema(schema);
  const api = Catalog.fromJson({
    catalogId: "urn:a2ui-solid:schema",
    protocolVersion: "1.0",
    $defs: parameters.$defs,
    functions: [{ name, ...options, parameters }],
  }).functions.get(name)!;
  const defaults = record(parameters.properties)
    ? Object.fromEntries(
        Object.entries(parameters.properties).flatMap(([key, property]) =>
          record(property) && Object.hasOwn(property, "default") ? [[key, property.default]] : [],
        ),
      )
    : {};
  return new JsonSolidFunction(
    api as JsonFunctionApi,
    (args, context, abortSignal) => {
      const resolved = { ...defaults, ...args };
      return execute(resolved, context, abortSignal);
    },
    () => withStandardValidation(api.schema, schema, parameters),
  );
}
