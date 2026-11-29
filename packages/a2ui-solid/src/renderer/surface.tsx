import { NodeResolver } from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import { type Component, createComponent, createMemo, onCleanup, Show } from "solid-js";

import { record } from "../schema";
import type {
  A2uiNodeProps,
  A2uiSurfaceProps,
  ResolvedAccessibility,
  SurfaceModel,
} from "../types";
import { useAccessibility } from "./accessibility";
import { NodeContext, SurfaceContext } from "./context";
import { createNodeProps, getHostStyle, renderable, type RenderableNode } from "./props";
import { fromA2uiSignal } from "./signals";

export function A2uiSurface(props: A2uiSurfaceProps): JSX.Element {
  return (
    <Show when={props.surface} keyed fallback={props.fallback}>
      {(surface) => renderSurface(surface, props)}
    </Show>
  );
}

function renderSurface(surface: SurfaceModel, props: A2uiSurfaceProps) {
  const resolver = new NodeResolver(surface);
  onCleanup(() => resolver.dispose());
  const root = fromA2uiSignal(resolver.rootNode);
  const context = { surface: () => surface, markdownRenderer: () => props.markdownRenderer };

  return (
    <SurfaceContext value={context}>
      <Show when={renderable(root())} fallback={props.fallback}>
        <div data-a2ui-surface={surface.id} class={props.class} style={props.style}>
          <A2uiNode node={root()} />
        </div>
      </Show>
    </SurfaceContext>
  );
}

export function A2uiNode(props: A2uiNodeProps): JSX.Element {
  return (
    <Show when={renderable(props.node) && props.node} keyed>
      {(node) => renderNode(node)}
    </Show>
  );
}

function readAccessibility(value: unknown): ResolvedAccessibility | undefined {
  if (!record(value)) return undefined;
  const { label, description, live, hidden } = value;
  return {
    label: typeof label === "string" ? label : undefined,
    description: typeof description === "string" ? description : undefined,
    live: live === "off" || live === "polite" || live === "assertive" ? live : undefined,
    hidden: typeof hidden === "boolean" ? hidden : undefined,
  };
}

function renderNode(node: RenderableNode) {
  const impl = node.impl;
  const props = createNodeProps(node, impl);
  // NodeResolver associates the implementation with this node's resolved props, but its
  // types do not express that relationship. Only dispatch this renderer with this proxy.
  // oxlint-disable-next-line typescript/consistent-type-assertions -- Bridge web_core's erased node props to the registered Solid renderer.
  const render = impl.render as Component<typeof props>;
  const accessibility = createMemo(() => readAccessibility(props["@accessibility"]));
  const { target, accessibilityTargetRef, validationErrorsRef } = useAccessibility(
    node,
    accessibility,
    () => props.isValid === false,
  );
  const context = {
    node: () => node,
    metadata: fromA2uiSignal(node.metadata),
    accessibilityTargetRef,
    validationErrorsRef,
  };
  return (
    <div
      data-a2ui-id={node.componentId}
      data-a2ui-component={node.type}
      role={
        !target() && (accessibility()?.label || accessibility()?.description) ? "group" : undefined
      }
      aria-label={target() ? undefined : accessibility()?.label}
      aria-description={target() ? undefined : accessibility()?.description}
      aria-live={accessibility()?.live}
      inert={Boolean(accessibility()?.hidden)}
      aria-hidden={
        accessibility()?.hidden === undefined
          ? undefined
          : accessibility()?.hidden
            ? "true"
            : "false"
      }
      style={{
        flex:
          typeof props.weight === "number" && Number.isFinite(props.weight)
            ? String(props.weight)
            : undefined,
        ...getHostStyle(impl, props),
      }}
    >
      <NodeContext value={context}>{createComponent(render, props)}</NodeContext>
    </div>
  );
}
