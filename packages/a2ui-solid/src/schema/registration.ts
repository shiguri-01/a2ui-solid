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
  SolidCatalogComponent,
  SolidComponentImplementation,
  StandardComponentDefinition,
  StandardFunctionDefinition,
} from "../types";
import {
  assertSupportedComponentKeywords,
  componentDocument,
  functionDocument,
} from "./catalog-document";
import { isCoreZodSchema } from "./core-zod";
import { record } from "./standard";

type ObjectOutputSchema = StandardJSONSchemaV1<unknown, object>;

const singleEntryCatalogHeader = { catalogId: "urn:a2ui-solid:schema", protocolVersion: "1.0" };

function hasZodSchema<T extends { readonly schema: unknown }>(
  definition: T,
): definition is Extract<T, { readonly schema: ComponentApi["schema"] }> {
  return isCoreZodSchema(definition.schema);
}

class JsonSolidComponent<P extends object>
  extends JsonComponentApi
  implements SolidComponentImplementation<P>
{
  // JsonComponentApi freezes its public properties in super().
  readonly #render: Component<P>;

  constructor(api: JsonComponentApi, render: Component<P>) {
    super(api.name, api.jsonSchema, () => api.schema);
    this.#render = render;
  }
  get render(): Component<P> {
    return this.#render;
  }
}

export function createComponentImplementation<S extends ObjectOutputSchema>(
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
export function createComponentImplementation<P extends object>(
  definitionOrApi: ComponentApi | StandardComponentDefinition<StandardJSONSchemaV1>,
  render: Component<P>,
): SolidComponentImplementation<P> {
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

export function isSolidComponentImplementation(value: unknown): value is SolidCatalogComponent {
  return (
    record(value) &&
    typeof value.name === "string" &&
    typeof value.render === "function" &&
    isCoreZodSchema(value.schema)
  );
}

class JsonSolidFunction extends JsonFunctionApi implements FunctionImplementation {
  readonly #execute: FunctionImplementation["execute"];

  constructor(api: JsonFunctionApi, execute: FunctionImplementation["execute"]) {
    super(api.name, api.jsonSchema, () => api.schema);
    this.#execute = execute;
  }
  get execute(): FunctionImplementation["execute"] {
    return this.#execute;
  }
}

export function createFunctionImplementation<
  S extends ObjectOutputSchema,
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
  definitionOrApi: FunctionApi | StandardFunctionDefinition<StandardJSONSchemaV1>,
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
