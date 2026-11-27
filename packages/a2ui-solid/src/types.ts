import type {
  A2uiMetadata,
  A2uiReturnType,
  ActionDispatchOptions,
  ComponentApi,
  ComponentNode,
  DataContext,
  FunctionApi,
  FunctionImplementation,
  InferA2uiReturnType,
  MarkdownRenderer,
  NodeAction,
  Signal as A2uiCoreSignal,
  SurfaceModel,
} from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import type { StandardJSONSchemaV1, StandardSchemaV1 } from "@standard-schema/spec";
import type { Accessor, Component } from "solid-js";

/** Wire representation of an A2UI v1.0 `DataBinding` (`common_types.json#/$defs/DataBinding`). */
export interface A2uiDataBinding {
  readonly "@path": string;
}

/** Wire representation of an A2UI v1.0 `FunctionCall` (`common_types.json#/$defs/FunctionCall`). */
export interface A2uiFunctionCall {
  readonly "@call": string;
  readonly catalogId?: string;
  readonly args?: Record<string, unknown>;
}

/** Wire representation of an A2UI v1.0 `ChildList` (`common_types.json#/$defs/ChildList`). */
export type A2uiChildListWire =
  | string[]
  | {
      readonly componentId: string;
      readonly path: string;
    };

/** Wire representation of an A2UI v1.0 `CheckRule` (`common_types.json#/$defs/CheckRule`). */
export interface A2uiCheckRule {
  readonly condition: A2uiDataBinding | A2uiFunctionCall;
  readonly message?: string;
}

/** Wire representation of an A2UI v1.0 `Action` (`common_types.json#/$defs/Action`). */
export type A2uiAction =
  | {
      readonly event: {
        readonly name: string;
        readonly userMessage?: A2uiDynamicString;
        readonly context?: Record<string, A2uiDynamicValue>;
      };
    }
  | {
      readonly functionCall: A2uiFunctionCall;
    };

declare const A2UI_CHILD_BRAND: unique symbol;
declare const A2UI_CHILD_LIST_BRAND: unique symbol;
declare const A2UI_CHECKS_BRAND: unique symbol;

/** Branded output type representing a single child component ID reference (`common_types.json#/$defs/Child`). */
export type A2uiChildRef = string & { readonly [A2UI_CHILD_BRAND]: true };

/** Branded output type representing a child component list or template (`common_types.json#/$defs/ChildList`). */
export type A2uiChildListRef = A2uiChildListWire & { readonly [A2UI_CHILD_LIST_BRAND]: true };

/** Branded output type representing A2UI validation check rules (`common_types.json#/$defs/CheckRule`[]). */
export type A2uiChecksRef = A2uiCheckRule[] & { readonly [A2UI_CHECKS_BRAND]: true };

/** Wire input/output union for `common_types.json#/$defs/DynamicString`. */
export type A2uiDynamicString = string | A2uiDataBinding | A2uiFunctionCall;

/** Wire input/output union for `common_types.json#/$defs/DynamicNumber`. */
export type A2uiDynamicNumber = number | A2uiDataBinding | A2uiFunctionCall;

/** Wire input/output union for `common_types.json#/$defs/DynamicBoolean`. */
export type A2uiDynamicBoolean = boolean | A2uiDataBinding | A2uiFunctionCall;

/** Wire input/output union for `common_types.json#/$defs/DynamicStringList`. */
export type A2uiDynamicStringList = string[] | A2uiDataBinding | A2uiFunctionCall;

/** Wire input/output union for `common_types.json#/$defs/DynamicValue`. */
export type A2uiDynamicValue =
  | string
  | number
  | boolean
  | unknown[]
  | Record<string, unknown>
  | A2uiDataBinding
  | A2uiFunctionCall;

/** Resolved accessibility attributes on a component node. */
export interface ResolvedAccessibility {
  label?: string;
  description?: string;
  live?: "off" | "polite" | "assertive";
  hidden?: boolean;
}

/** Structured v1.0 validation result item produced by `@checks`. */
export interface ValidationResultItem {
  valid: boolean;
  message: string;
  code?: string;
  severity: "error" | "warning" | "info";
}

type DynamicWireMarker =
  | A2uiDataBinding
  | A2uiFunctionCall
  | { readonly "@path": string }
  | { readonly path: string }
  | { readonly "@call": string }
  | { readonly call: string };

type ActionWireMarker =
  | A2uiAction
  | {
      readonly event: {
        readonly name: string;
        readonly context?: Record<string, unknown>;
        readonly userMessage?: unknown;
      };
    }
  | {
      readonly functionCall: {
        readonly "@call"?: string;
        readonly call?: string;
        readonly catalogId?: string;
        readonly args?: Record<string, unknown>;
      };
    };

type HasOnlyStringIndex<T> = string extends keyof T
  ? Exclude<keyof T, string | number> extends never
    ? T extends DynamicWireMarker
      ? false
      : true
    : false
  : false;

type StripDynamicWire<T> = 0 extends 1 & T
  ? T
  : T extends unknown
    ? T extends DynamicWireMarker
      ? never
      : T
    : never;

type IsDynamicProp<T> = 0 extends 1 & T
  ? false
  : unknown extends T
    ? false
    : [NonNullable<T>] extends [A2uiChildRef | A2uiChildListRef | A2uiChecksRef]
      ? false
      : [Extract<NonNullable<T>, DynamicWireMarker>] extends [never]
        ? false
        : true;

type IsChildListProp<T> = [NonNullable<T>] extends [A2uiChildListRef]
  ? true
  : [NonNullable<T>] extends [A2uiChildListWire]
    ? Extract<A2uiChildListWire, { componentId: string }> extends NonNullable<T>
      ? true
      : false
    : false;

type IsActionProp<T> = [NonNullable<T>] extends [never]
  ? false
  : [NonNullable<T>] extends [ActionWireMarker]
    ? HasOnlyStringIndex<NonNullable<T>> extends true
      ? false
      : true
    : false;

type Prettify<T> = {
  [K in keyof T]: T[K];
} & {};

/** Maps a single schema output property type to the runtime prop received by a Solid component. */
export type ResolveSolidProp<T> = 0 extends 1 & T
  ? T
  : unknown extends T
    ? unknown
    : [NonNullable<T>] extends [A2uiChildRef]
      ? ComponentNode | Extract<T, undefined>
      : IsChildListProp<T> extends true
        ? ComponentNode[] | Extract<T, undefined>
        : IsActionProp<T> extends true
          ? NodeAction | Extract<T, undefined>
          : IsDynamicProp<T> extends true
            ? [StripDynamicWire<NonNullable<T>>] extends [never]
              ? unknown
              : StripDynamicWire<T>
            : ResolveSolidNested<T>;

type ResolveSolidNested<T> = T extends A2uiCheckRule | readonly A2uiCheckRule[] | A2uiChecksRef
  ? T
  : T extends readonly (infer Item)[]
    ? ResolveSolidProp<Item>[]
    : T extends (...args: never[]) => unknown
      ? T
      : T extends object
        ? HasOnlyStringIndex<T> extends true
          ? T
          : Prettify<
              {
                [K in keyof T as K extends "@checks" ? never : K]: ResolveSolidProp<T[K]>;
              } & GenerateSolidSetters<T>
            >
        : T;

/** Generates two-way `set<Prop>` callbacks for dynamic properties. */
export type GenerateSolidSetters<T> = {
  [
    K in keyof T as K extends `@${string}`
      ? never
      : IsDynamicProp<T[K]> extends true
        ? `set${Capitalize<string & K>}`
        : never
  ]-?: (
    value: [StripDynamicWire<NonNullable<T[K]>>] extends [never]
      ? unknown
      : StripDynamicWire<NonNullable<T[K]>>,
  ) => void;
};

/** Common resolved props available on every rendered A2UI Solid component. */
export interface CommonResolvedComponentProps {
  weight?: number;
  isValid?: boolean;
  validationErrors?: string[];
  validationFailureMessages?: string[];
  validationResults?: ValidationResultItem[];
  accessibility?: ResolvedAccessibility;
  "@accessibility"?: ResolvedAccessibility;
}

/** Resolves a raw schema output object into the reactive `props` passed to a Solid component. */
export type ResolveSolidProps<T> = Prettify<
  (T extends object
    ? {
        [K in keyof T as K extends "@checks" ? never : K]: K extends "child"
          ? T[K] extends string | undefined
            ? ComponentNode | Extract<T[K], undefined>
            : ResolveSolidProp<T[K]>
          : ResolveSolidProp<T[K]>;
      } & GenerateSolidSetters<T>
    : T) &
    CommonResolvedComponentProps
>;

/** Resolves function argument schema output into runtime evaluated argument types. */
export type ResolveSolidFunctionArgs<T> = Prettify<{
  [K in keyof T]: IsDynamicProp<T[K]> extends true
    ? [StripDynamicWire<NonNullable<T[K]>>] extends [never]
      ? unknown
      : StripDynamicWire<T[K]>
    : T[K] extends readonly (infer Item)[]
      ? ResolveSolidFunctionArgs<{ item: Item }>["item"][]
      : T[K] extends object
        ? HasOnlyStringIndex<T[K]> extends true
          ? T[K]
          : ResolveSolidFunctionArgs<T[K]>
        : T[K];
}>;

/** Component definition using a Standard JSON Schema. */
export interface StandardComponentDefinition<
  S extends StandardJSONSchemaV1<any, any> = StandardJSONSchemaV1<
    Record<string, unknown>,
    Record<string, unknown>
  >,
> {
  readonly name: string;
  /** Draft 2020-12 object schema. Local refs must be direct property refs to self-contained definitions. Top-level extra properties may be open or closed, not constrained by another schema. */
  readonly schema: S;
  readonly checkable?: boolean;
  readonly allowedParents?: readonly string[];
  readonly allowedChildren?: readonly string[];
  readonly metadata?: A2uiMetadata;
}

/** Function definition using a Standard JSON Schema. */
export interface StandardFunctionDefinition<
  S extends StandardJSONSchemaV1<any, any> = StandardJSONSchemaV1<
    Record<string, unknown>,
    Record<string, unknown>
  >,
  TReturn extends A2uiReturnType = A2uiReturnType,
> {
  readonly name: string;
  readonly returnType: TReturn;
  /** Argument schema; follows the same restrictions as {@link StandardComponentDefinition.schema}. */
  readonly schema: S;
  readonly allowedCallers?: "rendererOnly" | "agentOnly" | "rendererOrAgent";
  readonly requiresUserActivation?: boolean;
  readonly description?: string;
}

/** A Solid 2.0 native A2UI component implementation compatible with `@a2ui/web_core` `Catalog`. */
export interface SolidComponentImplementation<
  P extends object = Record<string, unknown>,
> extends ComponentApi {
  readonly render: Component<P>;
}

/** Props for `<A2uiSurface />`. */
export interface A2uiSurfaceProps {
  surface: SurfaceModel | null | undefined;
  markdownRenderer?: MarkdownRenderer;
  fallback?: JSX.Element;
  class?: string | Record<string, boolean> | Array<string | Record<string, boolean> | undefined>;
  style?: JSX.CSSProperties | string;
}

/** Props for `<A2uiNode />`. */
export interface A2uiNodeProps {
  node: ComponentNode | null | undefined;
}

/** Ambient surface context provided by `<A2uiSurface />`. */
export interface A2uiSurfaceContextValue {
  readonly surface: Accessor<SurfaceModel>;
  readonly markdownRenderer: Accessor<MarkdownRenderer | undefined>;
}

/** Ambient node context provided by `<A2uiNode />` to custom and built-in Solid components. */
export interface A2uiNodeContextValue {
  readonly node: Accessor<ComponentNode>;
  readonly metadata: Accessor<A2uiMetadata | undefined>;
  /** Use `ref={accessibilityTargetRef()}` for elements that can unmount before the node. */
  readonly accessibilityTargetRef: { (): (element: Element) => void; (element: Element): void };
  /** Use `ref={validationErrorsRef()}` for elements that can unmount before the node. */
  readonly validationErrorsRef: {
    (): (element: HTMLElement) => void;
    (element: HTMLElement): void;
  };
}

/** Options for A2UI primitive field schema builders. */
export interface A2uiFieldOptions {
  readonly description?: string;
}

/** Options for `a2ui.object(...)`. */
export interface A2uiObjectOptions {
  readonly description?: string;
  readonly allowAdditionalProperties?: boolean;
}

type OptionalInputKeysOfShape<Shape extends Record<string, StandardJSONSchemaV1<any, any>>> = {
  [K in keyof Shape]: undefined extends StandardJSONSchemaV1.InferInput<Shape[K]> ? K : never;
}[keyof Shape];

type RequiredInputKeysOfShape<Shape extends Record<string, StandardJSONSchemaV1<any, any>>> =
  Exclude<keyof Shape, OptionalInputKeysOfShape<Shape>>;

type OptionalOutputKeysOfShape<Shape extends Record<string, StandardJSONSchemaV1<any, any>>> = {
  [K in keyof Shape]: undefined extends StandardJSONSchemaV1.InferOutput<Shape[K]> ? K : never;
}[keyof Shape];

type RequiredOutputKeysOfShape<Shape extends Record<string, StandardJSONSchemaV1<any, any>>> =
  Exclude<keyof Shape, OptionalOutputKeysOfShape<Shape>>;

export type InferShapeInput<Shape extends Record<string, StandardJSONSchemaV1<any, any>>> =
  Prettify<
    {
      [K in RequiredInputKeysOfShape<Shape>]: StandardJSONSchemaV1.InferInput<Shape[K]>;
    } & {
      [K in OptionalInputKeysOfShape<Shape>]?: StandardJSONSchemaV1.InferInput<Shape[K]>;
    }
  >;

export type InferShapeOutput<Shape extends Record<string, StandardJSONSchemaV1<any, any>>> =
  Prettify<
    {
      [K in RequiredOutputKeysOfShape<Shape>]: StandardJSONSchemaV1.InferOutput<Shape[K]>;
    } & {
      [K in OptionalOutputKeysOfShape<Shape>]?: StandardJSONSchemaV1.InferOutput<Shape[K]>;
    }
  >;

/** Schema-library-agnostic Standard JSON Schema builders for A2UI v1.0 wire types. */
export interface A2uiSchemaHelpers {
  dynamicString(
    options?: A2uiFieldOptions,
  ): StandardJSONSchemaV1<A2uiDynamicString, A2uiDynamicString>;
  dynamicNumber(
    options?: A2uiFieldOptions,
  ): StandardJSONSchemaV1<A2uiDynamicNumber, A2uiDynamicNumber>;
  dynamicBoolean(
    options?: A2uiFieldOptions,
  ): StandardJSONSchemaV1<A2uiDynamicBoolean, A2uiDynamicBoolean>;
  dynamicStringList(
    options?: A2uiFieldOptions,
  ): StandardJSONSchemaV1<A2uiDynamicStringList, A2uiDynamicStringList>;
  dynamicValue(
    options?: A2uiFieldOptions,
  ): StandardJSONSchemaV1<A2uiDynamicValue, A2uiDynamicValue>;
  child(options?: A2uiFieldOptions): StandardJSONSchemaV1<string, A2uiChildRef>;
  childList(options?: A2uiFieldOptions): StandardJSONSchemaV1<A2uiChildListWire, A2uiChildListRef>;
  action(options?: A2uiFieldOptions): StandardJSONSchemaV1<A2uiAction, A2uiAction>;
  checks(options?: A2uiFieldOptions): StandardJSONSchemaV1<A2uiCheckRule[], A2uiChecksRef>;
  weight(options?: A2uiFieldOptions): StandardJSONSchemaV1<number, number>;
  optional<S extends StandardJSONSchemaV1<any, any>>(
    schema: S,
  ): StandardJSONSchemaV1<
    StandardJSONSchemaV1.InferInput<S> | undefined,
    StandardJSONSchemaV1.InferOutput<S> | undefined
  >;
  optional<S extends StandardJSONSchemaV1<any, any>>(
    schema: S,
    defaultValue: NonNullable<StandardJSONSchemaV1.InferOutput<S>>,
  ): StandardJSONSchemaV1<
    StandardJSONSchemaV1.InferInput<S> | undefined,
    NonNullable<StandardJSONSchemaV1.InferOutput<S>>
  >;
  object<Shape extends Record<string, StandardJSONSchemaV1<any, any>>>(
    shape: Shape,
    options?: A2uiObjectOptions,
  ): StandardJSONSchemaV1<InferShapeInput<Shape>, InferShapeOutput<Shape>>;
}

export type {
  A2uiCoreSignal,
  A2uiMetadata,
  A2uiReturnType,
  ActionDispatchOptions,
  ComponentApi,
  ComponentNode,
  DataContext,
  FunctionApi,
  FunctionImplementation,
  InferA2uiReturnType,
  MarkdownRenderer,
  NodeAction,
  StandardJSONSchemaV1,
  StandardSchemaV1,
  SurfaceModel,
};
