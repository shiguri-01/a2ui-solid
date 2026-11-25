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
const allocatedTagNames = new Set<string>();

function sanitizeTagSegment(name: string): string {
  const normalized = name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "component";
}

function isTagNameTaken(tagName: string): boolean {
  return (
    allocatedTagNames.has(tagName) ||
    (typeof customElements !== "undefined" && customElements.get(tagName) !== undefined)
  );
}

/**
 * Generates a valid, unique `a2ui-solid-<name>` custom element tag, appending
 * `-2`, `-3`, ... until unused in both this module and `customElements`.
 */
function computeTagName(name: string): string {
  const baseTagName = `a2ui-solid-${sanitizeTagSegment(name)}`;
  let candidate = baseTagName;
  let suffix = 2;
  while (isTagNameTaken(candidate)) {
    candidate = `${baseTagName}-${suffix++}`;
  }
  allocatedTagNames.add(candidate);
  return candidate;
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

  // Forward `render`, `view`, and API fields explicitly so class-based
  // implementations keep prototype methods and getters when adapted.
  const render = Object.hasOwn(implementation, "render")
    ? implementation.render
    : implementation.render.bind(implementation);
  const view = implementation.view
    ? Object.hasOwn(implementation, "view")
      ? implementation.view
      : implementation.view.bind(implementation)
    : undefined;

  const entry: SolidComponentImplementation<Schema> & WebComponentImplementation<Schema> = {
    ...implementation,
    name: implementation.name,
    schema: implementation.schema,
    allowedParents: implementation.allowedParents,
    allowedChildren: implementation.allowedChildren,
    ...(implementation.metadata !== undefined ? { metadata: implementation.metadata } : {}),
    render,
    ...(view ? { view } : {}),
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
