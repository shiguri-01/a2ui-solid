import type { Catalog, SurfaceModel } from "@a2ui/web_core";
import {
  isWebComponentImplementation,
  type WebComponentImplementation,
} from "@a2ui/web_core/universal";
import type { ZodTypeAny } from "zod";

import type { SolidCatalogComponent, SolidComponentImplementation } from "../types";
import { SolidHostBase } from "./solid-host-element";

const webComponentCache = new WeakMap<SolidComponentImplementation, WebComponentImplementation>();
const preparedCatalogs = new WeakSet<Catalog<SolidCatalogComponent>>();
const tagNameCounts = new Map<string, number>();

/**
 * `a2ui-solid-<name>`, with an incrementing suffix (`-2`, ...) when two
 * different implementations share a component name.
 */
function computeTagName(name: string): string {
  const baseTagName = `a2ui-solid-${name.toLowerCase()}`;
  const count = (tagNameCounts.get(baseTagName) ?? 0) + 1;
  tagNameCounts.set(baseTagName, count);
  return count === 1 ? baseTagName : `${baseTagName}-${count}`;
}

/**
 * Returns the Web Component host form of a Solid catalog entry (`tagName`,
 * `element`), cached per implementation. Entries that already name an element
 * are returned as is.
 */
export function toWebComponent<Schema extends ZodTypeAny = ZodTypeAny>(
  implementation: SolidComponentImplementation<Schema> | WebComponentImplementation<Schema>,
): WebComponentImplementation<Schema> {
  if (isWebComponentImplementation(implementation)) {
    return implementation;
  }

  const cached = webComponentCache.get(implementation);
  if (cached) {
    return cached as WebComponentImplementation<Schema>;
  }

  const entry: WebComponentImplementation<Schema> = {
    ...implementation,
    tagName: computeTagName(implementation.name),
    // `customElements` refuses to define one class under two tag names.
    element: class extends SolidHostBase {},
  };

  webComponentCache.set(implementation, entry);
  return entry;
}

function prepareCatalog(catalog: Catalog<SolidCatalogComponent>): void {
  if (preparedCatalogs.has(catalog)) return;

  preparedCatalogs.add(catalog);
  const components = catalog.components as Map<string, SolidCatalogComponent>;
  for (const [name, implementation] of components) {
    if (!isWebComponentImplementation(implementation)) {
      components.set(name, toWebComponent(implementation));
    }
  }
}

/**
 * Replaces every Solid entry in `surface`'s catalogs (`defaultCatalog` and
 * `availableCatalogs`) with its Web Component host form, once per catalog.
 */
export function prepareCatalogs(surface: SurfaceModel<SolidCatalogComponent>): void {
  if (surface.defaultCatalog) prepareCatalog(surface.defaultCatalog);
  for (const catalog of surface.availableCatalogs.values()) prepareCatalog(catalog);
}
