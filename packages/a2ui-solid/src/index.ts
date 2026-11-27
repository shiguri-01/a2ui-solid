import {
  Catalog,
  type ComponentApi,
  type DataContext,
  type FunctionApi,
  type FunctionImplementation,
  type InferA2uiReturnType,
  type InferredComponentApiSchemaType,
} from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { Accessor, Component } from "solid-js";

import type {
  A2uiCoreSignal,
  A2uiNodeContextValue,
  A2uiNodeProps,
  A2uiSchemaHelpers,
  A2uiSurfaceContextValue,
  A2uiSurfaceProps,
  ResolveSolidFunctionArgs,
  ResolveSolidProps,
  SolidComponentImplementation,
  StandardComponentDefinition,
  StandardFunctionDefinition,
  StandardJSONSchema,
} from "./types";

export * from "./types";

export const BASIC_CATALOG_ID = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

function notImplemented(name: string): never {
  throw new Error(`Not implemented: ${name}`);
}

export const a2ui: A2uiSchemaHelpers = {
  dynamicString: () => notImplemented("a2ui.dynamicString"),
  dynamicNumber: () => notImplemented("a2ui.dynamicNumber"),
  dynamicBoolean: () => notImplemented("a2ui.dynamicBoolean"),
  dynamicStringList: () => notImplemented("a2ui.dynamicStringList"),
  dynamicValue: () => notImplemented("a2ui.dynamicValue"),
  child: () => notImplemented("a2ui.child"),
  childList: () => notImplemented("a2ui.childList"),
  action: () => notImplemented("a2ui.action"),
  checks: () => notImplemented("a2ui.checks"),
  weight: () => notImplemented("a2ui.weight"),
  optional: () => notImplemented("a2ui.optional"),
  object: () => notImplemented("a2ui.object"),
};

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
  _definitionOrApi: unknown,
  _render: unknown,
): SolidComponentImplementation<any> {
  return notImplemented("createComponentImplementation");
}

export function isSolidComponentImplementation(
  _value: unknown,
): _value is SolidComponentImplementation<any> {
  return notImplemented("isSolidComponentImplementation");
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
  _definitionOrApi: unknown,
  _execute: unknown,
): FunctionImplementation {
  return notImplemented("createFunctionImplementation");
}

export function fromA2uiSignal<T>(_signal: A2uiCoreSignal<T>): Accessor<T> {
  return notImplemented("fromA2uiSignal");
}

export function A2uiSurface(_props: A2uiSurfaceProps): JSX.Element {
  return notImplemented("A2uiSurface");
}

export function A2uiNode(_props: A2uiNodeProps): JSX.Element {
  return notImplemented("A2uiNode");
}

export function useA2uiSurface(): A2uiSurfaceContextValue {
  return notImplemented("useA2uiSurface");
}

export function useA2uiNode(): A2uiNodeContextValue {
  return notImplemented("useA2uiNode");
}

function stubComponent(name: string): SolidComponentImplementation<any> {
  return {
    name,
    get schema(): never {
      return notImplemented(`${name}.schema`);
    },
    render: () => notImplemented(name),
  };
}

export const A2uiText: SolidComponentImplementation<any> = stubComponent("Text");
export const A2uiImage: SolidComponentImplementation<any> = stubComponent("Image");
export const A2uiIcon: SolidComponentImplementation<any> = stubComponent("Icon");
export const A2uiVideo: SolidComponentImplementation<any> = stubComponent("Video");
export const A2uiAudioPlayer: SolidComponentImplementation<any> = stubComponent("AudioPlayer");
export const A2uiRow: SolidComponentImplementation<any> = stubComponent("Row");
export const A2uiColumn: SolidComponentImplementation<any> = stubComponent("Column");
export const A2uiList: SolidComponentImplementation<any> = stubComponent("List");
export const A2uiCard: SolidComponentImplementation<any> = stubComponent("Card");
export const A2uiTabs: SolidComponentImplementation<any> = stubComponent("Tabs");
export const A2uiModal: SolidComponentImplementation<any> = stubComponent("Modal");
export const A2uiDivider: SolidComponentImplementation<any> = stubComponent("Divider");
export const A2uiButton: SolidComponentImplementation<any> = stubComponent("Button");
export const A2uiTextField: SolidComponentImplementation<any> = stubComponent("TextField");
export const A2uiCheckBox: SolidComponentImplementation<any> = stubComponent("CheckBox");
export const A2uiChoicePicker: SolidComponentImplementation<any> = stubComponent("ChoicePicker");
export const A2uiSlider: SolidComponentImplementation<any> = stubComponent("Slider");
export const A2uiDateTimeInput: SolidComponentImplementation<any> = stubComponent("DateTimeInput");

export const SOLID_BASIC_COMPONENTS: readonly SolidComponentImplementation<any>[] = [];

export const basicCatalog: Catalog<
  SolidComponentImplementation<any>,
  FunctionImplementation
> = new Catalog(BASIC_CATALOG_ID, "1.0", [], []);
