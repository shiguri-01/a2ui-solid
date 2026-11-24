import type { ComponentApi, ComponentNode, SurfaceModel } from "@a2ui/web_core";
import { type Accessor, createSignal, type Setter } from "solid-js";

import type { SolidHostElement } from "./catalog/solid-host-element";
import type { SolidComponentImplementation } from "./types";

/** A connected host and the node it currently holds. */
export interface HostEntry {
  readonly host: SolidHostElement;
  readonly node: ComponentNode<SolidComponentImplementation>;
}

/**
 * Identifies an element that Solid rendered through `WebComponentNode`. The
 * Solid content rendered beside that element portals the hosts it owns: the
 * Solid hosts another renderer (a Lit `Column`, say) created below it.
 */
export class HostOwner {
  declare private readonly nominal: never;

  constructor(readonly surface?: SurfaceModel<ComponentApi>) {}
}

const renderedOwners = new WeakMap<Element, HostOwner>();

/** Records that Solid rendered `element`, under the identity `owner`. */
export function markSolidRendered(element: Element, owner: HostOwner): void {
  renderedOwners.set(element, owner);
}

/** Whether Solid rendered `element` directly (rather than another renderer). */
export function isSolidRendered(element: Element): boolean {
  return renderedOwners.has(element);
}

/**
 * The owner of the nearest element above `element` that Solid rendered,
 * crossing shadow roots; `null` when there is none.
 */
export function ownerAbove(element: Element): HostOwner | null {
  let current: Node | null = element.parentNode;
  while (current) {
    const owner = current instanceof Element ? renderedOwners.get(current) : undefined;
    if (owner) return owner;
    current = current instanceof ShadowRoot ? current.host : current.parentNode;
  }
  return null;
}

/**
 * Reactive registry grouping connected host entries by their owning
 * `HostOwner`, backed directly by per-owner Solid 2.0 signals that auto-evict
 * when unobserved.
 */
export class OwnerRegistry<Owner, Key, Entry> {
  protected readonly records = new Map<Key, { entry: Entry; owner: Owner }>();
  private readonly signals = new Map<
    Owner,
    [Accessor<readonly Entry[]>, Setter<readonly Entry[]>]
  >();

  protected upsert(
    key: Key,
    owner: Owner,
    buildEntry: (prev: Entry | undefined) => Entry,
    sameEntry: (prev: Entry) => boolean,
  ): void {
    const current = this.records.get(key);
    if (current && current.owner === owner && sameEntry(current.entry)) return;
    const entry = current && sameEntry(current.entry) ? current.entry : buildEntry(current?.entry);
    this.records.set(key, { entry, owner });
    if (current && current.owner !== owner) this.publish(current.owner);
    this.publish(owner);
  }

  delete(key: Key): void {
    const current = this.records.get(key);
    if (!current) return;
    this.records.delete(key);
    this.publish(current.owner);
  }

  /** Every registered entry, in registration order. */
  entries(): readonly Entry[] {
    return [...this.records.values()].map(({ entry }) => entry);
  }

  /** Reactive list of entries currently owned by `owner`. */
  forOwner(owner: Owner): Accessor<readonly Entry[]> {
    let pair = this.signals.get(owner);
    if (!pair) {
      const [get, set] = createSignal<readonly Entry[]>(this.compute(owner), {
        ownedWrite: true,
        unobserved: () => {
          this.signals.delete(owner);
        },
      });
      pair = [get, set];
      this.signals.set(owner, pair);
    }
    return pair[0];
  }

  private compute(owner: Owner): readonly Entry[] {
    const result: Entry[] = [];
    for (const { entry, owner: entryOwner } of this.records.values()) {
      if (entryOwner === owner) result.push(entry);
    }
    return result;
  }

  private publish(owner: Owner): void {
    const pair = this.signals.get(owner);
    if (pair) {
      pair[1](() => this.compute(owner));
    }
  }
}

/**
 * The Solid hosts currently connected for one surface that another renderer
 * created, grouped by their nearest Solid-rendered `HostOwner`.
 */
export class HostRegistry extends OwnerRegistry<HostOwner | null, SolidHostElement, HostEntry> {
  private static readonly registries = new WeakMap<SurfaceModel<ComponentApi>, HostRegistry>();

  static forSurface(surface: SurfaceModel<ComponentApi>): HostRegistry {
    let registry = HostRegistry.registries.get(surface);
    if (!registry) {
      registry = new HostRegistry();
      HostRegistry.registries.set(surface, registry);
    }
    return registry;
  }

  add(
    host: SolidHostElement,
    node: ComponentNode<SolidComponentImplementation>,
    owner: HostOwner | null,
  ): void {
    this.upsert(
      host,
      owner,
      () => ({ host, node }),
      (prev) => prev.node === node,
    );
  }
}
