import {
  type A2uiMetadata,
  type ComponentApi,
  GenericBinder,
  type InferredComponentApiSchemaType,
  type ResolveA2uiProps,
} from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import { type Component, createComponent, createSignal, onCleanup, Show, untrack } from "solid-js";

import { getHostRefs, type HostRefs } from "./catalog/solid-host-element";
import {
  createNodeView,
  createReactivePropsProxy,
  getSynthesizedSetterKeys,
  type NodeViewState,
} from "./node-view";
import { createLazyAccessor } from "./reactivity";
import type {
  NodeViewProps,
  SolidComponentImplementation,
  SolidComponentProps,
  SolidRenderProps,
} from "./types";

/** Copies only `ComponentApi` fields so wrapping a Web Component strips `tagName` / `element`. */
function pickComponentApi<Api extends ComponentApi>(api: Api): ComponentApi<Api["schema"]> {
  return {
    name: api.name,
    schema: api.schema,
    allowedParents: api.allowedParents,
    allowedChildren: api.allowedChildren,
    ...(api.metadata !== undefined ? { metadata: api.metadata } : {}),
  };
}

function readSnapshot<T>(binding: GenericBinder<T>): Record<string, unknown> {
  return (binding.snapshot as Record<string, unknown>) ?? {};
}

function wrapNodeView(
  renderFromState: (viewState: NodeViewState, refs: HostRefs) => JSX.Element,
): Component<NodeViewProps> {
  return (viewProps) => {
    const node = untrack(() => viewProps.node);
    const viewState = createNodeView(
      node,
      untrack(() => viewProps.buildChild),
    );
    return renderFromState(viewState, getHostRefs(node));
  };
}

/**
 * Creates a Solid 2.0 component implementation using the deep generic binder.
 * The component body runs once per mounted node; reading `p.props.*` inside JSX
 * updates only the affected DOM bindings.
 */
export function createComponentImplementation<Api extends ComponentApi>(
  api: Api,
  RenderComponent: Component<
    SolidComponentProps<ResolveA2uiProps<InferredComponentApiSchemaType<Api>>>
  >,
): SolidComponentImplementation<Api["schema"]> {
  type Props = ResolveA2uiProps<InferredComponentApiSchemaType<Api>>;
  const setterKeys = getSynthesizedSetterKeys(api.schema);

  const RenderWrapper: Component<SolidRenderProps> = (wrapperProps) => (
    <Show when={wrapperProps.context} keyed>
      {(context) => {
        const binding = new GenericBinder<Props>(context, api.schema);
        const [snapshot, setSnapshot] = createSignal<Record<string, unknown>>(
          readSnapshot(binding),
          { ownedWrite: true },
        );

        const sub = binding.subscribe(() => {
          setSnapshot(() => readSnapshot(binding));
        });
        onCleanup(() => {
          sub.unsubscribe();
          binding.dispose();
        });

        const readMetadata = createLazyAccessor(() => {
          const [meta, setMeta] = createSignal<A2uiMetadata | undefined>(
            context.componentModel.metadata,
            { ownedWrite: true },
          );
          const metaSub = context.componentModel.onMetadataChanged.subscribe(() => {
            setMeta(() => context.componentModel.metadata);
          });
          onCleanup(() => metaSub.unsubscribe());
          return meta;
        });

        return createComponent(RenderComponent, {
          props: createReactivePropsProxy<Props>(snapshot, setterKeys),
          context,
          get buildChild() {
            return wrapperProps.buildChild;
          },
          get accessibilityRef() {
            return wrapperProps.accessibilityRef;
          },
          get validationErrorsRef() {
            return wrapperProps.validationErrorsRef;
          },
          get metadata() {
            return readMetadata();
          },
        });
      }}
    </Show>
  );

  return {
    ...pickComponentApi(api),
    render: RenderWrapper,
    view: wrapNodeView((viewState, refs) =>
      createComponent(RenderComponent, {
        props: viewState.reactiveProps as Props,
        buildChild: viewState.viewBuildChild,
        context: viewState.context,
        accessibilityRef: refs.accessibilityRef,
        validationErrorsRef: refs.validationErrorsRef,
        get metadata() {
          return viewState.metadata;
        },
      }),
    ),
  };
}

/** Creates a Solid 2.0 component implementation without the generic binder. */
export function createBinderlessComponentImplementation<Api extends ComponentApi>(
  api: Api,
  RenderComponent: Component<SolidRenderProps>,
): SolidComponentImplementation<Api["schema"]> {
  return {
    ...pickComponentApi(api),
    render: RenderComponent,
    view: wrapNodeView((viewState, refs) =>
      createComponent(RenderComponent, {
        context: viewState.context,
        buildChild: viewState.rawBuildChild,
        accessibilityRef: refs.accessibilityRef,
        validationErrorsRef: refs.validationErrorsRef,
        get metadata() {
          return viewState.metadata;
        },
      }),
    ),
  };
}
