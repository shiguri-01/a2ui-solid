import {
  type ComponentContext,
  type ComponentNode,
  effect as a2uiEffect,
  getValue,
  peekValue,
  setValue,
} from "@a2ui/web_core";
import {
  type A2uiWebComponentElement,
  type AccessibilityTargets,
  bindHostAccessibility,
  createAccessibilityTargets,
} from "@a2ui/web_core/universal";

import { HostRegistry, isSolidRendered, ownerAbove } from "../host-registry";
import type { SolidComponentImplementation } from "../types";

type ElementRef = (element: Element | null) => void;

/** A node's accessibility targets and the stable ref callbacks that set them. */
export interface HostRefs extends AccessibilityTargets {
  readonly accessibilityRef: ElementRef;
  readonly validationErrorsRef: ElementRef;
}

const hostRefs = new WeakMap<ComponentNode, HostRefs>();

export function getHostRefs(node: ComponentNode): HostRefs {
  let refs = hostRefs.get(node);
  if (!refs) {
    const targets = createAccessibilityTargets();
    refs = {
      ...targets,
      accessibilityRef: (element) => setValue(targets.target, element),
      validationErrorsRef: (element) => setValue(targets.errors, element),
    };
    hostRefs.set(node, refs);
  }
  return refs;
}

/**
 * Whether `element` is still inside `host`'s composed subtree (crossing any
 * intervening `ShadowRoot` boundaries). Returns `false` if detached or moved
 * elsewhere in the document.
 */
function isOwnedByHost(host: Element, element: Element): boolean {
  let current: Node | null = element;
  while (current) {
    if (current === host) return true;
    current = current instanceof ShadowRoot ? current.host : current.parentNode;
  }
  return false;
}

/**
 * Collects `host` plus any enclosing `ShadowRoot`s between `element` and `host`
 * so removals inside nested shadow trees are observed too.
 */
function collectObservedRoots(host: Element, element: Element | null, roots: Set<Node>): void {
  if (!element) return;
  let current: Node | null = element;
  while (current && current !== host) {
    if (current instanceof ShadowRoot) {
      roots.add(current);
      current = current.host;
    } else {
      current = current.parentNode;
    }
  }
}

/**
 * The custom element that stands in the DOM for a node implemented in Solid
 * (for example `<a2ui-solid-badge>`). When Solid creates it, Solid renders the
 * node's content as its children. When another renderer creates it (a Lit
 * `Column` rendering its children), it registers with its surface's
 * `HostRegistry` under the nearest Solid-rendered element above it.
 */
export interface SolidHostElement extends A2uiWebComponentElement {
  node?: ComponentNode<SolidComponentImplementation>;
}

// Guard HTMLElement so importing this module works in DOM-less / SSR environments.
const ElementBase: typeof HTMLElement =
  typeof HTMLElement === "undefined" ? (class {} as unknown as typeof HTMLElement) : HTMLElement;

/** The behaviour every host shares; `toWebComponent` derives one subclass per tag name. */
export class SolidHostBase extends ElementBase implements SolidHostElement {
  context?: ComponentContext;
  private _node?: ComponentNode<SolidComponentImplementation>;
  private registry?: HostRegistry;
  private accessibilityNode?: ComponentNode<SolidComponentImplementation>;
  private accessibilityRefs?: HostRefs;
  private stopAccessibility?: () => void;
  private stopTargetWatch?: () => void;
  private targetObserver?: MutationObserver;

  connectedCallback() {
    this.style.display = "contents";
    this.register();
    this.bindAccessibility();
  }

  disconnectedCallback() {
    // Deferred so synchronous reparenting keeps the portal and its Solid state.
    queueMicrotask(() => {
      if (!this.isConnected) {
        // Keep registration when detached by a Solid 2.0 <Errored>/<Loading>
        // boundary while still attached under our Solid ancestor and live.
        if (!this._node?.disposed && ownerAbove(this) !== null) {
          return;
        }
        this.registry?.delete(this);
        this.registry = undefined;
        this.unbindAccessibility();
      }
    });
  }

  set node(node: ComponentNode<SolidComponentImplementation> | undefined) {
    this._node = node;
    this.context = node?.context;
    this.register();
    this.bindAccessibility();
  }

  get node(): ComponentNode<SolidComponentImplementation> | undefined {
    return this._node;
  }

  private register() {
    const node = this._node;
    if (!this.isConnected || !node || isSolidRendered(this)) return;
    const owner = ownerAbove(this);
    const surface = owner?.surface ?? node.context?.dataContext.surface;
    if (!surface) return;
    const registry = HostRegistry.forSurface(surface);
    if (this.registry !== registry) {
      this.registry?.delete(this);
      this.registry = registry;
    }
    registry.add(this, node, owner);
  }

  private bindAccessibility() {
    const node = this._node;
    if (!this.isConnected || node === this.accessibilityNode) return;
    this.unbindAccessibility();
    this.accessibilityNode = node;
    if (node) {
      const refs = getHostRefs(node);
      this.accessibilityRefs = refs;
      this.stopAccessibility = bindHostAccessibility(this, node, refs);
      this.watchDetachedTargets(refs);
    }
  }

  /**
   * Solid's `ref` callback fires on element creation and does not pass `null`
   * when an element inside `<Show>` unmounts. Observe this host and any
   * intervening shadow roots while a target is active, clearing refs that leave
   * this host's composed subtree.
   */
  private watchDetachedTargets(refs: HostRefs) {
    if (typeof MutationObserver === "undefined") return;

    const reconcileTargets = () => {
      const target = peekValue(refs.target);
      if (target && !isOwnedByHost(this, target)) setValue(refs.target, null);
      const errors = peekValue(refs.errors);
      if (errors && !isOwnedByHost(this, errors)) setValue(refs.errors, null);
    };

    this.stopTargetWatch = a2uiEffect(() => {
      const target = getValue(refs.target);
      const errors = getValue(refs.errors);

      this.targetObserver?.disconnect();
      this.targetObserver = undefined;

      if (target !== null || errors !== null) {
        const roots = new Set<Node>([this]);
        collectObservedRoots(this, target, roots);
        collectObservedRoots(this, errors, roots);

        const observer = new MutationObserver(reconcileTargets);
        for (const root of roots) {
          observer.observe(root, { childList: true, subtree: true });
        }
        this.targetObserver = observer;
      }
    });
  }

  private unbindAccessibility() {
    this.stopTargetWatch?.();
    this.stopTargetWatch = undefined;
    this.targetObserver?.disconnect();
    this.targetObserver = undefined;
    if (this.accessibilityRefs) {
      const target = peekValue(this.accessibilityRefs.target);
      if (target && isOwnedByHost(this, target)) setValue(this.accessibilityRefs.target, null);
      const errors = peekValue(this.accessibilityRefs.errors);
      if (errors && isOwnedByHost(this, errors)) setValue(this.accessibilityRefs.errors, null);
      this.accessibilityRefs = undefined;
    }
    this.stopAccessibility?.();
    this.stopAccessibility = undefined;
    this.accessibilityNode = undefined;
  }
}
