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
import {
  assertSupportedComponentKeywords,
  componentDocument,
  functionDocument,
} from "./catalog-document";
import { record } from "./standard";

type Schema = StandardJSONSchemaV1;

const singleEntryCatalogHeader = { catalogId: "urn:a2ui-solid:schema", protocolVersion: "1.0" };

function hasZodSchema<T extends { readonly schema: unknown }>(
  definition: T,
): definition is Extract<T, { readonly schema: ComponentApi["schema"] }> {
  const { schema } = definition;
  return record(schema) && typeof schema.safeParse === "function" && record(schema._def);
}

const renderers = new WeakMap<JsonComponentApi, Component<any>>();

class JsonSolidComponent extends JsonComponentApi implements SolidComponentImplementation<any> {
  constructor(api: JsonComponentApi, render: Component<any>) {
    super(api.name, api.jsonSchema, () => api.schema);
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
  definitionOrApi: ComponentApi | StandardComponentDefinition<Schema>,
  render: Component<any>,
): SolidComponentImplementation<any> {
  if (definitionOrApi instanceof JsonComponentApi) {
    assertSupportedComponentKeywords(definitionOrApi.name, definitionOrApi.jsonSchema);
    return new JsonSolidComponent(definitionOrApi, render);
  }

  if (hasZodSchema(definitionOrApi)) {
    return { ...definitionOrApi, schema: definitionOrApi.schema, render };
  }

  const { name } = definitionOrApi;
  const catalog = Catalog.fromJson({
    ...singleEntryCatalogHeader,
    components: { [name]: componentDocument(definitionOrApi) },
  });
  const api = catalog.components.get(name);
  if (!(api instanceof JsonComponentApi)) {
    throw new TypeError(`Expected catalog component '${name}' to be a JsonComponentApi.`);
  }
  return new JsonSolidComponent(api, render);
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
  definitionOrApi: FunctionApi | StandardFunctionDefinition<Schema>,
  execute: FunctionImplementation["execute"],
): FunctionImplementation {
  if (definitionOrApi instanceof JsonFunctionApi)
    return new JsonSolidFunction(definitionOrApi, execute);
  if (hasZodSchema(definitionOrApi)) return implementCoreFunction(definitionOrApi, execute);

  const { name } = definitionOrApi;
  const catalog = Catalog.fromJson({
    ...singleEntryCatalogHeader,
    functions: { [name]: functionDocument(definitionOrApi) },
  });
  const api = catalog.functions.get(name);
  if (!(api instanceof JsonFunctionApi)) {
    throw new TypeError(`Expected catalog function '${name}' to be a JsonFunctionApi.`);
  }
  return new JsonSolidFunction(api, execute);
}
