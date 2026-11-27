import { NodeResolver, peekValue } from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import { createComponent, createMemo, createStore, onCleanup, Show } from "solid-js";

import type {
  A2uiNodeProps,
  A2uiSurfaceProps,
  ComponentNode,
  ResolvedAccessibility,
  SolidComponentImplementation,
  SurfaceModel,
} from "../types";
import { useAccessibility } from "./accessibility";
import { NodeContext, SurfaceContext } from "./context";
import { getHostStyle, renderable, resolvedProps, staticDefaults } from "./props";
import { fromA2uiSignal, subscribe } from "./signals";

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
      {(node) => renderNode(node, node.impl)}
    </Show>
  );
}

function renderNode(node: ComponentNode, impl: SolidComponentImplementation<any>) {
  // Box snapshots so store reads track field replacement without proxying the
  // core's nodes, signals, and binding instances.
  let previous = peekValue(node.props);
  const [raw, setRaw] = createStore<Record<string, () => unknown>>(
    Object.fromEntries(Object.entries(previous).map(([key, value]) => [key, () => value])),
  );
  subscribe(node.props, (next) =>
    setRaw((draft) => {
      for (const key of Object.keys(previous)) {
        if (!Object.hasOwn(next, key)) delete draft[key];
      }
      for (const [key, value] of Object.entries(next)) {
        if (!Object.hasOwn(previous, key) || !Object.is(previous[key], value)) {
          draft[key] = () => value;
        }
      }
      previous = next;
    }),
  );
  const props = resolvedProps(raw, staticDefaults(impl), true);
  const accessibility = createMemo(
    () => props["@accessibility"] as ResolvedAccessibility | undefined,
  );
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
          : (String(Boolean(accessibility()?.hidden)) as "true" | "false")
      }
      style={{
        flex:
          typeof props.weight === "number" && Number.isFinite(props.weight)
            ? String(props.weight)
            : undefined,
        ...getHostStyle(impl, props),
      }}
    >
      <NodeContext value={context}>{createComponent(impl.render, props)}</NodeContext>
    </div>
  );
}
