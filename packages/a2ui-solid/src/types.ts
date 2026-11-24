import type { A2uiMetadata, ComponentApi, ComponentContext, ComponentNode } from "@a2ui/web_core";
import type { WebComponentImplementation } from "@a2ui/web_core/universal";
import type { JSX } from "@solidjs/web";
import type { Component } from "solid-js";
import type { ZodTypeAny } from "zod";

/** Renders a resolved child node, or falls back for an unresolved id. */
export type NodeBuildChild = (
  child: ComponentNode<SolidCatalogComponent> | string,
  basePath?: string,
) => JSX.Element;

/** What a component implementation's `view` receives from the node surface. */
export type NodeViewProps = {
  node: ComponentNode<SolidCatalogComponent>;
  buildChild: NodeBuildChild;
};

/**
 * What a Solid implementation's `render` receives (used by binderless and
 * standalone render-only implementations).
 */
export type SolidRenderProps = {
  context: ComponentContext;
  buildChild: (id: string, basePath?: string) => JSX.Element;
  readonly metadata?: A2uiMetadata;
  /**
   * Pass to the element that should carry `accessibility.label`,
   * `accessibility.description` and the validation state, such as the
   * component's input (`<input ref={p.accessibilityRef} />`).
   */
  accessibilityRef?: (element: Element | null) => void;
  /**
   * Pass to the element that shows the validation errors. While there are
   * errors, the `accessibilityRef` element gets `aria-describedby` pointing at
   * it, and it gets an `id` if it has none.
   */
  validationErrorsRef?: (element: Element | null) => void;
};

/** A catalog entry implemented as a Solid 2.0 component. */
export interface SolidComponentImplementation<
  Schema extends ZodTypeAny = ZodTypeAny,
> extends ComponentApi<Schema> {
  render: Component<SolidRenderProps>;
  view?: Component<NodeViewProps>;
}

/** Any entry a Solid catalog can hold: a Solid component or a Web Component. */
export type SolidCatalogComponent<Schema extends ZodTypeAny = ZodTypeAny> =
  | SolidComponentImplementation<Schema>
  | WebComponentImplementation<Schema>;

/** What the generic binder hands a presentational Solid component. */
export type SolidComponentProps<T> = SolidRenderProps & {
  /**
   * Reactive proxy over the component's resolved props. Read properties
   * inside JSX, memos, or effects (e.g. `p.props.text`) for fine-grained
   * updates without re-running the component body.
   */
  readonly props: T;
};
