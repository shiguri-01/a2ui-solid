import {
  effect,
  getValue,
  isComponentNode,
  isWritable,
  NodeResolver,
  peekValue,
  PLACEHOLDER_TYPE,
  ResolvedBinding,
} from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import {
  createComponent,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createStore,
  onCleanup,
  Show,
  useContext,
  type Accessor,
} from "solid-js";

import { Div } from "./elements";
import { isSolidComponentImplementation } from "./registration";
import { record } from "./schema";
import type {
  A2uiCoreSignal,
  A2uiNodeContextValue,
  A2uiNodeProps,
  A2uiSurfaceContextValue,
  A2uiSurfaceProps,
  ComponentNode,
  ResolvedAccessibility,
  SolidComponentImplementation,
  SurfaceModel,
} from "./types";

const SurfaceContext = createContext<A2uiSurfaceContextValue | null>(null);
const NodeContext = createContext<A2uiNodeContextValue | null>(null);

export function useA2uiSurface(): A2uiSurfaceContextValue {
  const context = useContext(SurfaceContext);
  if (!context) throw new Error("useA2uiSurface must be used inside A2uiSurface.");
  return context;
}

export function useMarkdownRenderer() {
  return useContext(SurfaceContext)?.markdownRenderer ?? (() => undefined);
}

export function useA2uiNode(): A2uiNodeContextValue {
  const context = useContext(NodeContext);
  if (!context) throw new Error("useA2uiNode must be used inside A2uiNode.");
  return context;
}

function subscribe<T>(source: A2uiCoreSignal<T>, update: (value: T) => void) {
  let initial = true;
  const stop = effect(() => {
    const value = getValue(source);
    if (!initial) update(value);
  });
  initial = false;
  onCleanup(stop);
}

export function fromA2uiSignal<T>(signal: A2uiCoreSignal<T>): Accessor<T> {
  const [value, setValue] = createSignal<T>(() => peekValue(signal));
  subscribe(signal, (next) => setValue(() => next));
  return value;
}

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
        <Div data-a2ui-surface={surface.id} class={props.class} style={props.style}>
          <A2uiNode node={root()} />
        </Div>
      </Show>
    </SurfaceContext>
  );
}

export function renderable(node: ComponentNode | null | undefined): node is ComponentNode & {
  impl: SolidComponentImplementation<any>;
} {
  return (
    !!node &&
    !node.isPlaceholder &&
    node.type !== PLACEHOLDER_TYPE &&
    isSolidComponentImplementation(node.impl)
  );
}

export function A2uiNode(props: A2uiNodeProps): JSX.Element {
  const parent = useContext(NodeContext);
  return (
    <Show when={renderable(props.node) && props.node} keyed>
      {(node) => renderNode(node, node.impl, parent)}
    </Show>
  );
}

function resolvedValue(value: unknown): unknown {
  if (value instanceof ResolvedBinding) return value.value;
  if (Array.isArray(value)) {
    return value.map((item) => resolvedValue(item));
  }
  if (record(value) && !isComponentNode(value)) return resolvedProps(value);
  return value;
}

function staticDefaults(impl: SolidComponentImplementation<any>) {
  const schema = "jsonSchema" in impl ? impl.jsonSchema : undefined;
  if (!record(schema) || !record(schema.properties)) return {};
  return Object.fromEntries(
    Object.entries(schema.properties).flatMap(([key, property]) =>
      record(property) && Object.hasOwn(property, "default") ? [[key, property.default]] : [],
    ),
  );
}

function resolvedProps(
  source: Record<string, unknown>,
  defaults: Record<string, unknown> = {},
  boxed = false,
) {
  const read = (key: string) => {
    const value = source[key];
    return boxed && typeof value === "function" ? value() : value;
  };
  return new Proxy(Object.create(null) as Record<string, unknown>, {
    get(_, key) {
      if (typeof key !== "string") return undefined;
      if (key === "validationFailureMessages") return read("validationErrors");
      const value = read(key);
      if (value !== undefined) return resolvedValue(value);
      if (Object.hasOwn(defaults, key)) return defaults[key];
      if (/^set[A-Z]/.test(key)) {
        const bindingKey = key[3]!.toLowerCase() + key.slice(4);
        return (next: unknown) => {
          const binding = read(bindingKey);
          if (binding instanceof ResolvedBinding && isWritable(binding)) binding.set(next);
        };
      }
      return undefined;
    },
    has(_, key) {
      return key in source || Object.hasOwn(defaults, key);
    },
    ownKeys() {
      return [...new Set([...Object.keys(source), ...Object.keys(defaults)])];
    },
    getOwnPropertyDescriptor(_, key) {
      if (key in source || Object.hasOwn(defaults, key)) {
        return { enumerable: true, configurable: true };
      }
    },
  });
}

function elementRef<T extends Element>(onRegister?: (element: T) => void) {
  const [current, setCurrent] = createSignal<T>();
  const ref = (element: T) => {
    onRegister?.(element);
    setCurrent(() => element);
  };
  return [current, ref] as const;
}

function setAria(element: Element, name: string, value: string | undefined) {
  if (value === undefined) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

function useAccessibility(
  node: ComponentNode,
  accessibility: Accessor<ResolvedAccessibility | undefined>,
  invalid: Accessor<boolean>,
) {
  const [host, hostRef] = elementRef<HTMLElement>();
  const [target, accessibilityTargetRef] = elementRef<Element>();
  const [errors, validationErrorsRef] = elementRef<HTMLElement>((element) => {
    element.id ||= node.id + "-errors";
  });
  let labelledElement: Element | undefined;
  let originalLabel: string | undefined;
  let originalDescription: string | undefined;
  let validationId: string | undefined;
  let fallbackRole = false;

  createEffect(
    () => ({
      host: host(),
      target: target(),
      errorId: errors()?.id,
      attributes: accessibility(),
      invalid: invalid(),
    }),
    (state) => {
      if (!state.host) return;
      const { host, target, attributes } = state;
      const element = target ?? host;
      const hidden = attributes?.hidden;
      setAria(host, "aria-live", attributes?.live);
      setAria(host, "aria-hidden", hidden === undefined ? undefined : String(!!hidden));
      host.toggleAttribute("inert", !!hidden);
      host.inert = !!hidden;

      if (element !== labelledElement) {
        labelledElement = element;
        originalLabel = element.getAttribute("aria-label") ?? undefined;
        originalDescription = element.getAttribute("aria-description") ?? undefined;
        validationId = undefined;
      }
      setAria(element, "aria-label", attributes?.label ?? originalLabel);
      setAria(element, "aria-description", attributes?.description ?? originalDescription);
      setAria(element, "aria-invalid", state.invalid ? "true" : undefined);
      if (target) {
        host.removeAttribute("aria-label");
        host.removeAttribute("aria-description");
      }

      if (!target && (attributes?.label || attributes?.description)) {
        if (!host.hasAttribute("role")) {
          host.setAttribute("role", "group");
          fallbackRole = true;
        }
      } else if (fallbackRole && host.getAttribute("role") === "group") {
        host.removeAttribute("role");
        fallbackRole = false;
      }

      const nextId = state.invalid ? state.errorId : undefined;
      if (validationId || nextId) {
        const tokens = new Set(
          (element.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean),
        );
        if (validationId) tokens.delete(validationId);
        if (nextId) tokens.add(nextId);
        setAria(element, "aria-describedby", tokens.size ? [...tokens].join(" ") : undefined);
        validationId = nextId;
      }
    },
  );
  return { hostRef, accessibilityTargetRef, validationErrorsRef };
}

export function flexAlignment(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (value === "start" || value === "end") return "flex-" + value;
  return value.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
}

function renderNode(
  node: ComponentNode,
  impl: SolidComponentImplementation<any>,
  parent: A2uiNodeContextValue | null,
) {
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
  const layout = node.type === "Row" || node.type === "Column";
  const weighted = createMemo(() => {
    const type = parent?.node().type;
    return type === "Row" || type === "Column";
  });
  const accessibility = createMemo(
    () => props["@accessibility"] as ResolvedAccessibility | undefined,
  );
  const { hostRef, accessibilityTargetRef, validationErrorsRef } = useAccessibility(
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
    <Div
      ref={hostRef}
      data-a2ui-id={node.componentId}
      data-a2ui-component={node.type}
      style={{
        flex: weighted() && typeof props.weight === "number" ? String(props.weight) : undefined,
        display: layout ? "flex" : undefined,
        "flex-direction": layout ? (node.type === "Row" ? "row" : "column") : undefined,
        "justify-content": layout ? flexAlignment(props.justify) : undefined,
        "align-items": layout ? flexAlignment(props.align) : undefined,
      }}
    >
      <NodeContext value={context}>{createComponent(impl.render, props)}</NodeContext>
    </Div>
  );
}
