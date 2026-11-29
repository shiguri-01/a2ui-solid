import {
  isComponentNode,
  isWritable,
  peekValue,
  PLACEHOLDER_TYPE,
  ResolvedBinding,
} from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import { createStore } from "solid-js";
import { ZodDefault, ZodObject } from "zod";

import { isSolidComponentImplementation, record } from "../schema";
import type { ComponentApi, ComponentNode, SolidComponentImplementation } from "../types";
import { subscribe } from "./signals";

const hostStyles = new WeakMap<object, (values: Record<string, unknown>) => JSX.CSSProperties>();
type Cache<R> = WeakMap<object, { value: R }>;
const defaultsCache: Cache<Record<string, unknown>> = new WeakMap();
const unwrappedCache: Cache<unknown> = new WeakMap();

function memoize<R>(cache: Cache<R>, key: object, compute: () => R): R {
  const cached = cache.get(key);
  if (cached) return cached.value;
  const value = compute();
  cache.set(key, { value });
  return value;
}

export function withHostStyle<I extends SolidComponentImplementation<never>>(
  impl: I,
  compute: (values: Record<string, unknown>) => JSX.CSSProperties,
): I {
  hostStyles.set(impl, compute);
  return impl;
}

export function getHostStyle(
  impl: ComponentApi,
  values: Record<string, unknown>,
): JSX.CSSProperties | undefined {
  return hostStyles.get(impl)?.(values);
}

export type RenderableNode = ComponentNode & { impl: SolidComponentImplementation<never> };

export function renderable(node: ComponentNode | null | undefined): node is RenderableNode {
  return (
    !!node &&
    !node.isPlaceholder &&
    node.type !== PLACEHOLDER_TYPE &&
    isSolidComponentImplementation(node.impl)
  );
}

export function flexAlignment(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value === "start" || value === "end"
    ? `flex-${value}`
    : value.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
}

function zodFieldDefaults(schema: unknown): Record<string, unknown> {
  if (!(schema instanceof ZodObject)) return {};
  const shape: unknown = schema.shape;
  if (!record(shape)) return {};
  const defaults: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(shape)) {
    let current = field;
    while (record(current)) {
      if (current instanceof ZodDefault) {
        defaults[key] = current._def.defaultValue();
        break;
      }
      const definition = current._def;
      current = record(definition) ? definition.innerType : undefined;
    }
  }
  return defaults;
}

function resolvedValue(value: unknown): unknown {
  if (value instanceof ResolvedBinding) return value.value;
  if (Array.isArray(value)) return memoize(unwrappedCache, value, () => value.map(resolvedValue));
  if (record(value) && !isComponentNode(value))
    return memoize(unwrappedCache, value, () => resolvedProps(value));
  return value;
}

function resolvedProps<T>(
  source: Record<string, T | undefined>,
  defaults: Record<string, unknown> = {},
  unwrap: (value: T | undefined) => unknown = (value) => value,
): Record<string, unknown> {
  const read = (key: string) => unwrap(source[key]);
  const setters = new Map<string, (next: unknown) => void>();
  const has = (key: PropertyKey) => key in source || Object.hasOwn(defaults, key);

  function bindingSetter(key: string) {
    const existing = setters.get(key);
    if (existing) return existing;

    const bindingKey = key.charAt(3).toLowerCase() + key.slice(4);
    const setter = (next: unknown) => {
      const currentBinding = read(bindingKey);
      if (currentBinding instanceof ResolvedBinding && isWritable(currentBinding))
        currentBinding.set(next);
    };
    setters.set(key, setter);
    return setter;
  }

  const target: Record<string, unknown> = {};
  Object.setPrototypeOf(target, null);
  return new Proxy(target, {
    get(_, key) {
      if (typeof key !== "string") return undefined;
      if (key === "validationFailureMessages") return read("validationErrors");
      const value = resolvedValue(read(key));
      if (value !== undefined) return value;
      if (Object.hasOwn(defaults, key)) return defaults[key];
      if (/^set[A-Z]/.test(key)) return bindingSetter(key);
      return undefined;
    },
    has: (_, key) => has(key),
    ownKeys: () => [...new Set([...Object.keys(source), ...Object.keys(defaults)])],
    getOwnPropertyDescriptor: (_, key) =>
      has(key) ? { enumerable: true, configurable: true } : undefined,
  });
}

export function createNodeProps(node: ComponentNode, impl: ComponentApi) {
  let previous = peekValue(node.props);
  const [fieldReaders, setFieldReaders] = createStore<Record<string, () => unknown>>(
    Object.fromEntries(Object.entries(previous).map(([key, value]) => [key, () => value])),
  );
  subscribe(node.props, (next) => {
    setFieldReaders((draft) => {
      for (const key of Object.keys(previous)) {
        if (!Object.hasOwn(next, key)) delete draft[key];
      }
      for (const [key, value] of Object.entries(next)) {
        if (!Object.hasOwn(previous, key) || !Object.is(previous[key], value)) {
          draft[key] = () => value;
        }
      }
      previous = next;
    });
  });

  const defaults = memoize(defaultsCache, impl, () => zodFieldDefaults(impl.schema));
  return resolvedProps(fieldReaders, defaults, (field) =>
    typeof field === "function" ? field() : field,
  );
}
