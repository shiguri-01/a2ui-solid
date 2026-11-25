import {
  type A2uiMetadata,
  type ComponentContext,
  type ComponentNode,
  isComponentNode,
  isWritable,
  type NodeProps,
  ResolvedBinding,
  scrapeSchemaBehavior,
  type SurfaceModel,
} from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import {
  type Accessor,
  createComponent,
  createContext,
  createMemo,
  createSignal,
  For,
  getOwner,
  onCleanup,
  onSettled,
  runWithOwner,
  Show,
  untrack,
  useContext,
} from "solid-js";
import type { ZodTypeAny } from "zod";

import { getHostRefs } from "./catalog/solid-host-element";
import { HostOwner, HostRegistry } from "./host-registry";
import { HostPortal } from "./HostPortal";
import { HostedMarkdown } from "./markdown-hosts";
import { createLazyAccessor, createSignalValue } from "./reactivity";
import type { NodeBuildChild, SolidCatalogComponent, SolidComponentImplementation } from "./types";
import { WebComponentNode } from "./WebComponentNode";

export const SurfaceContext = createContext<SurfaceModel<SolidCatalogComponent> | null>(null);

/** Returns the enclosing `SurfaceModel`, or `undefined` outside `<A2uiSurface>`. */
export function useA2uiSurface(): SurfaceModel<SolidCatalogComponent> | undefined {
  return useContext(SurfaceContext) ?? undefined;
}

function useRequiredSurface(
  node?: ComponentNode<SolidCatalogComponent>,
): SurfaceModel<SolidCatalogComponent> {
  const surface = useContext(SurfaceContext);
  if (surface) return surface;
  if (node) {
    return requireContext(node).dataContext.surface as SurfaceModel<SolidCatalogComponent>;
  }
  throw new Error("A2UI node views must be rendered inside an <A2uiSurface>.");
}

function requireContext(node: ComponentNode): ComponentContext {
  if (!node.context) {
    throw new Error(`A2UI views render only resolved nodes; '${node.componentId}' has no context.`);
  }
  return node.context;
}

function isSolidImplementation(
  impl: SolidCatalogComponent | undefined,
): impl is SolidComponentImplementation {
  return impl !== undefined && "render" in impl;
}

function readBound<T extends object>(target: T, prop: PropertyKey): unknown {
  const value = Reflect.get(target, prop, target);
  return typeof value === "function" ? value.bind(target) : value;
}

const NOOP = () => {};
const EMPTY_KEY_SET: ReadonlySet<string> = new Set();

/**
 * Returns the exact top-level `set*` keys synthesized by `@a2ui/web_core`
 * for `DYNAMIC` schema properties.
 */
export function getSynthesizedSetterKeys(schema: ZodTypeAny | undefined): ReadonlySet<string> {
  if (!schema) return EMPTY_KEY_SET;
  const behavior = scrapeSchemaBehavior(schema);
  if (behavior.type !== "OBJECT") return EMPTY_KEY_SET;

  const keys = new Set<string>();
  for (const [key, childBehavior] of Object.entries(behavior.shape)) {
    if (childBehavior.type === "DYNAMIC") {
      keys.add(`set${key.charAt(0).toUpperCase()}${key.slice(1)}`);
    }
  }
  return keys;
}

const reportedUnresolved = new WeakMap<SurfaceModel<SolidCatalogComponent>, Set<string>>();

/** Reports an unresolved child reference once per `(id, requestedPath)` after settle. */
function UnresolvedChildReference(props: {
  surface: SurfaceModel<SolidCatalogComponent>;
  id: string;
  requestedPath: string;
  detail: string;
}): JSX.Element {
  onSettled(() => {
    untrack(() => {
      let seen = reportedUnresolved.get(props.surface);
      if (!seen) {
        seen = new Set();
        reportedUnresolved.set(props.surface, seen);
      }
      const key = JSON.stringify([props.id, props.requestedPath]);
      if (!seen.has(key)) {
        seen.add(key);
        const message = `Unresolved child reference '${props.id}' at '${props.requestedPath}': ${props.detail}`;
        void props.surface.dispatchError({ code: "UNRESOLVED_CHILD_REFERENCE", message });
      }
    });
  });
  return null;
}

type ChildIndex = Map<string, ComponentNode<SolidCatalogComponent>>;

const scopedChildRefs = new WeakMap<
  ComponentNode,
  { readonly id: string; readonly basePath: string }
>();

function getScopedChildRef(child: ComponentNode<SolidCatalogComponent>) {
  let ref = scopedChildRefs.get(child);
  if (!ref || ref.id !== child.id || ref.basePath !== child.dataPath) {
    ref = { id: child.id, basePath: child.dataPath };
    scopedChildRefs.set(child, ref);
  }
  return ref;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function toViewValue(parent: ComponentNode, value: unknown, index: ChildIndex): unknown {
  if (isComponentNode(value)) {
    const child = value as ComponentNode<SolidCatalogComponent>;
    index.set(child.id, child);
    return child.dataPath !== parent.dataPath ? getScopedChildRef(child) : child.id;
  }
  if (value instanceof ResolvedBinding) return toViewValue(parent, value.value, index);
  if (Array.isArray(value)) return value.map((item) => toViewValue(parent, item, index));
  if (isPlainObject(value)) return toViewProps(parent, value, index);
  return value;
}

function toViewProps(
  parent: ComponentNode,
  props: Record<string, unknown>,
  index: ChildIndex,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(props)) {
    if (inner instanceof ResolvedBinding) {
      result[key] = toViewValue(parent, inner.value, index);
      result[`set${key.charAt(0).toUpperCase()}${key.slice(1)}`] = isWritable(inner)
        ? inner.set
        : NOOP;
    } else {
      result[key] = toViewValue(parent, inner, index);
    }
  }
  return result;
}

/**
 * Fine-grained reactive Proxy over an `Accessor<Record<string, unknown>>`:
 * - Per-key `createMemo` owned by the component prevents unrelated prop updates.
 * - Explicitly identified synthesized `set*` setters return stable forwarding closures;
 *   all other properties (including `set*`-named actions) remain reactively tracked.
 */
export function createReactivePropsProxy<T = Record<string, unknown>>(
  getProps: Accessor<Record<string, unknown>>,
  synthesizedSetterKeys: ReadonlySet<string> = EMPTY_KEY_SET,
): T {
  const owner = getOwner();
  const keyMemos = new Map<PropertyKey, Accessor<unknown>>();
  const setterForwarders = new Map<string, (...args: unknown[]) => unknown>();

  const getKeyMemo = (prop: PropertyKey): Accessor<unknown> => {
    let memo = keyMemos.get(prop);
    if (!memo) {
      const factory = () => createMemo(() => getProps()[prop as string]);
      memo = owner ? runWithOwner(owner, factory)! : factory();
      keyMemos.set(prop, memo);
    }
    return memo;
  };

  return new Proxy({} as Record<string, unknown>, {
    get(_target, prop) {
      if (typeof prop === "string" && synthesizedSetterKeys.has(prop)) {
        let forwarder = setterForwarders.get(prop);
        if (!forwarder) {
          forwarder = (...args: unknown[]) => {
            const fn = untrack(() => getProps()[prop]);
            return typeof fn === "function"
              ? (fn as (...a: unknown[]) => unknown)(...args)
              : undefined;
          };
          setterForwarders.set(prop, forwarder);
        }
        return forwarder;
      }
      return getKeyMemo(prop)();
    },
    has(_target, prop) {
      return prop in getProps();
    },
    ownKeys() {
      return Reflect.ownKeys(getProps());
    },
    getOwnPropertyDescriptor(_target, prop) {
      const current = getProps();
      return prop in current
        ? { configurable: true, enumerable: true, value: current[prop as string] }
        : undefined;
    },
  }) as T;
}

type ChildLookupResult =
  | { readonly kind: "node"; readonly node: ComponentNode<SolidCatalogComponent> }
  | {
      readonly kind: "unresolved";
      readonly id: string;
      readonly requestedPath: string;
      readonly detail: string;
    }
  | { readonly kind: "raw"; readonly id: string };

function sameChildLookup(a: ChildLookupResult, b: ChildLookupResult): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "node") return b.kind === "node" && a.node === b.node;
  if (a.kind === "unresolved") {
    return (
      b.kind === "unresolved" &&
      a.id === b.id &&
      a.requestedPath === b.requestedPath &&
      a.detail === b.detail
    );
  }
  return b.kind === "raw" && a.id === b.id;
}

export interface NodeViewState {
  readonly viewProps: Accessor<NodeProps>;
  readonly reactiveProps: NodeProps;
  readonly metadata: A2uiMetadata | undefined;
  readonly context: ComponentContext;
  readonly viewBuildChild: (id: string, basePath?: string) => JSX.Element;
  readonly rawBuildChild: (id: string, basePath?: string) => JSX.Element;
}

/**
 * Subscribes to a node's props and adapts them to Solid 2.0's fine-grained
 * reactivity: converted props, lazy metadata tracking, and reactive
 * `viewBuildChild` / `rawBuildChild` helpers.
 */
export function createNodeView(node: ComponentNode, buildChild: NodeBuildChild): NodeViewState {
  const baseContext = requireContext(node);
  const surface = useRequiredSurface(node as ComponentNode<SolidCatalogComponent>);
  const resolved = createSignalValue(node.props);
  const readMetadata = createLazyAccessor(() => createSignalValue(node.metadata));

  const trackedModel = new Proxy(baseContext.componentModel, {
    get(target, prop) {
      if (prop === "metadata") return readMetadata();
      if (prop === "extensions") return readMetadata()?.extensions;
      return readBound(target, prop);
    },
    set(target, prop, value) {
      return Reflect.set(target, prop, value, target);
    },
  });
  const context = new Proxy(baseContext, {
    get(target, prop) {
      return prop === "componentModel" ? trackedModel : readBound(target, prop);
    },
  });

  const viewState = createMemo(() => {
    const index: ChildIndex = new Map();
    return {
      viewProps: toViewProps(node, resolved(), index) as NodeProps,
      childIndex: index,
    };
  });

  const viewProps = createMemo(() => viewState().viewProps);
  const reactiveProps = createReactivePropsProxy<NodeProps>(
    viewProps,
    getSynthesizedSetterKeys(node.impl?.schema),
  );

  // Track active raw-ID buildChild slots per (componentId, requestedPath) so
  // duplicate references (e.g. children: ["a", "a"]) resolve to distinct
  // ComponentNodes ("a", "a#2") instead of collapsing onto the first edge.
  const rawSlots = new Map<string, symbol[]>();
  const [rawSlotVersion, setRawSlotVersion] = createSignal(0, { ownedWrite: true });

  const claimRawSlot = (slotKey: string): symbol => {
    const token = Symbol();
    let list = rawSlots.get(slotKey);
    if (!list) {
      list = [];
      rawSlots.set(slotKey, list);
    }
    list.push(token);
    if (getOwner()) {
      onCleanup(() => {
        const current = rawSlots.get(slotKey);
        if (!current) return;
        const idx = current.indexOf(token);
        if (idx !== -1) current.splice(idx, 1);
        if (current.length === 0) rawSlots.delete(slotKey);
        setRawSlotVersion((v) => v + 1);
      });
    }
    return token;
  };

  const lookupRaw = (
    index: ChildIndex,
    id: string,
    requested: string,
    slotKey: string,
    slotToken: symbol,
  ): ChildLookupResult => {
    // Allow explicit edge tokens (node DOM id or disambiguated instanceId like "p#2").
    const explicit =
      index.get(id) ??
      [...index.values()].find(
        (child) => child.instanceId === id && child.instanceId !== child.componentId,
      );
    if (explicit && explicit.componentId !== id) {
      return { kind: "node", node: explicit };
    }

    const instances = [...index.values()].filter((child) => child.componentId === id);
    const matching = instances.filter((child) => child.dataPath === requested);
    if (matching.length > 0) {
      rawSlotVersion();
      const slots = rawSlots.get(slotKey);
      const occurrence = slots ? slots.indexOf(slotToken) : 0;
      const childNode = occurrence >= 0 ? matching[occurrence] : undefined;
      if (childNode) return { kind: "node", node: childNode };
      return {
        kind: "unresolved",
        id,
        requestedPath: requested,
        detail: `only ${matching.length} resolved reference(s) exist for '${id}' at '${requested}'.`,
      };
    }

    const elsewhere = [...new Set(instances.map((child) => child.dataPath))];
    if (elsewhere.length > 0) {
      return {
        kind: "unresolved",
        id,
        requestedPath: requested,
        detail:
          `instances exist at ${elsewhere.join(", ")}. Instances are created only at ` +
          `the data paths the payload implies; buildChild selects among them.`,
      };
    }
    return { kind: "raw", id };
  };

  const makeBuildChild =
    (byToken: boolean) =>
    (id: string, basePath?: string): JSX.Element => {
      const requested = basePath ?? node.dataPath;
      const slotKey = JSON.stringify([id, requested]);
      const slotToken = byToken ? undefined : claimRawSlot(slotKey);

      const lookup = createMemo<ChildLookupResult>(
        () => {
          const index = viewState().childIndex;
          if (byToken) {
            const byId = index.get(id);
            if (byId) return { kind: "node", node: byId };
          }
          return lookupRaw(index, id, requested, slotKey, slotToken ?? Symbol());
        },
        { equals: sameChildLookup },
      );
      return (
        <Show when={lookup()} keyed>
          {(entry) =>
            entry.kind === "node" ? (
              buildChild(entry.node, basePath)
            ) : entry.kind === "unresolved" ? (
              <UnresolvedChildReference
                surface={surface}
                id={entry.id}
                requestedPath={entry.requestedPath}
                detail={entry.detail}
              />
            ) : (
              buildChild(entry.id, basePath)
            )
          }
        </Show>
      );
    };

  return {
    viewProps,
    reactiveProps,
    get metadata() {
      return readMetadata();
    },
    context,
    viewBuildChild: makeBuildChild(true),
    rawBuildChild: makeBuildChild(false),
  };
}

function RenderOnlyView(props: {
  node: ComponentNode<SolidCatalogComponent>;
  impl: SolidComponentImplementation;
  buildChild: NodeBuildChild;
}): JSX.Element {
  const node = untrack(() => props.node);
  const viewState = createNodeView(
    node,
    untrack(() => props.buildChild),
  );
  const refs = getHostRefs(node);
  return createComponent(
    untrack(() => props.impl.render),
    {
      context: viewState.context,
      buildChild: viewState.rawBuildChild,
      accessibilityRef: refs.accessibilityRef,
      validationErrorsRef: refs.validationErrorsRef,
      get metadata() {
        return viewState.metadata;
      },
    },
  );
}

/** Renders a resolved node as its implementation's custom element (placeholders render nothing). */
export function NodeElement(props: { node: ComponentNode<SolidCatalogComponent> }): JSX.Element {
  const ambientSurface = useContext(SurfaceContext);
  const resolvedNode = createMemo(() =>
    props.node.isPlaceholder || !props.node.impl ? undefined : props.node,
  );

  return (
    <Show when={resolvedNode()} keyed>
      {(node) => {
        const surface =
          ambientSurface ??
          (requireContext(node).dataContext.surface as SurfaceModel<SolidCatalogComponent>);
        const owner = new HostOwner(surface);

        if (isSolidImplementation(node.impl)) {
          return (
            <>
              <WebComponentNode node={node} owner={owner}>
                <NodeContent node={node} />
              </WebComponentNode>
              <HostedMarkdown owner={owner} />
            </>
          );
        }

        return (
          <>
            <WebComponentNode node={node} owner={owner} />
            <HostedChildren surface={surface} owner={owner} />
            <HostedMarkdown owner={owner} />
          </>
        );
      }}
    </Show>
  );
}

/** Portals each Solid host registered for `(surface, owner)`. */
export function HostedChildren(props: {
  surface: SurfaceModel<SolidCatalogComponent>;
  owner: HostOwner | null;
}): JSX.Element {
  return (
    <For each={HostRegistry.forSurface(props.surface).forOwner(props.owner)()}>
      {(entry) => (
        <HostPortal mount={entry.host}>
          <NodeContent node={entry.node} />
        </HostPortal>
      )}
    </For>
  );
}

/** Renders the Solid implementation inside one host element. */
function NodeContent(props: { node: ComponentNode<SolidCatalogComponent> }): JSX.Element {
  const node = untrack(() => props.node);
  const surface = useRequiredSurface(node);

  const buildChild: NodeBuildChild = (child, basePath) => {
    if (isComponentNode(child)) return <NodeElement node={child} />;

    const detail = surface.componentsModel.get(child)
      ? "the component exists, but the catalog schema does not mark the referencing " +
        "property as a component id. Use componentId() or childList() from " +
        "@a2ui/web_core."
      : "no component with this id exists on the surface.";

    return (
      <UnresolvedChildReference
        surface={surface}
        id={child}
        requestedPath={basePath ?? node.dataPath}
        detail={detail}
      />
    );
  };

  const solidImpl = !node.disposed && isSolidImplementation(node.impl) ? node.impl : undefined;

  return (
    <Show when={solidImpl} keyed>
      {(impl) =>
        impl.view ? (
          <impl.view node={node} buildChild={buildChild} />
        ) : (
          <RenderOnlyView node={node} impl={impl} buildChild={buildChild} />
        )
      }
    </Show>
  );
}
