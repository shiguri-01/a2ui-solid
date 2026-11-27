import { isComponentNode, isWritable, PLACEHOLDER_TYPE, ResolvedBinding } from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";

import { isSolidComponentImplementation, record } from "../schema";
import type { ComponentNode, SolidComponentImplementation } from "../types";

const hostStyles = new WeakMap<object, (values: Record<string, unknown>) => JSX.CSSProperties>();
const defaultsCache = new WeakMap<object, Record<string, unknown>>();
const unwrappedCache = new WeakMap<object, unknown>();

function memoize<T extends object, R>(
  cache: WeakMap<object, unknown>,
  key: T,
  compute: () => R,
): R {
  if (cache.has(key)) return cache.get(key) as R;
  const value = compute();
  cache.set(key, value);
  return value;
}

export function withHostStyle<P extends object>(
  impl: SolidComponentImplementation<P>,
  compute: (values: P) => JSX.CSSProperties,
): SolidComponentImplementation<P> {
  hostStyles.set(impl, compute as (values: Record<string, unknown>) => JSX.CSSProperties);
  return impl;
}

export function getHostStyle(
  impl: SolidComponentImplementation<any>,
  values: Record<string, unknown>,
): JSX.CSSProperties | undefined {
  return hostStyles.get(impl)?.(values);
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

export function flexAlignment(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value === "start" || value === "end"
    ? `flex-${value}`
    : value.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
}

export function staticDefaults(impl: SolidComponentImplementation<any>): Record<string, unknown> {
  return memoize(defaultsCache, impl, () => {
    const out: Record<string, unknown> = {};
    const shape = record(impl.schema)
      ? typeof impl.schema.shape === "function"
        ? impl.schema.shape()
        : impl.schema.shape
      : undefined;
    if (!record(shape)) return out;
    for (const [key, field] of Object.entries(shape)) {
      for (let cur: unknown = field; record(cur) && record(cur._def); cur = cur._def.innerType) {
        if (cur._def.typeName === "ZodDefault" && typeof cur._def.defaultValue === "function") {
          out[key] = cur._def.defaultValue();
          break;
        }
      }
    }
    return out;
  });
}

function resolvedValue(value: unknown): unknown {
  if (value instanceof ResolvedBinding) return value.value;
  if (Array.isArray(value)) return memoize(unwrappedCache, value, () => value.map(resolvedValue));
  if (record(value) && !isComponentNode(value))
    return memoize(unwrappedCache, value, () => resolvedProps(value));
  return value;
}

export function resolvedProps(
  source: Record<string, unknown>,
  defaults: Record<string, unknown> = {},
  boxed = false,
): Record<string, unknown> {
  const setters = new Map<string, (next: unknown) => void>();
  const read = (key: string) => {
    const value = source[key];
    return boxed && typeof value === "function" ? value() : value;
  };
  return new Proxy(Object.create(null) as Record<string, unknown>, {
    get(_, key) {
      if (typeof key !== "string") return undefined;
      if (key === "validationFailureMessages") return read("validationErrors");
      const raw = read(key);
      const value = raw === undefined ? undefined : resolvedValue(raw);
      if (value !== undefined) return value;
      if (Object.hasOwn(defaults, key)) return defaults[key];
      if (/^set[A-Z]/.test(key)) {
        let setter = setters.get(key);
        if (!setter) {
          const bindingKey = key[3]!.toLowerCase() + key.slice(4);
          setter = (next: unknown) => {
            const binding = read(bindingKey);
            if (binding instanceof ResolvedBinding && isWritable(binding)) binding.set(next);
          };
          setters.set(key, setter);
        }
        return setter;
      }
      return undefined;
    },
    has: (_, key) => key in source || Object.hasOwn(defaults, key),
    ownKeys: () => [...new Set([...Object.keys(source), ...Object.keys(defaults)])],
    getOwnPropertyDescriptor: (_, key) =>
      key in source || Object.hasOwn(defaults, key)
        ? { enumerable: true, configurable: true }
        : undefined,
  });
}
