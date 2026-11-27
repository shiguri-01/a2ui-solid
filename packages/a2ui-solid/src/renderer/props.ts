import {
  isComponentNode,
  isWritable,
  peekValue,
  PLACEHOLDER_TYPE,
  ResolvedBinding,
} from "@a2ui/web_core";
import type { JSX } from "@solidjs/web";
import { createStore } from "solid-js";

import { isSolidComponentImplementation, record } from "../schema";
import type { ComponentNode, SolidComponentImplementation } from "../types";
import { subscribe } from "./signals";

const hostStyles = new WeakMap<object, (values: Record<string, unknown>) => JSX.CSSProperties>();
const defaultsCache = new WeakMap<object, Record<string, unknown>>();
const unwrappedCache = new WeakMap<object, unknown>();

function memoize<R>(cache: WeakMap<object, R>, key: object, compute: () => R): R {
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

function schemaDefaults(schema: unknown): Record<string, unknown> {
  if (!record(schema)) return {};
  const shape = typeof schema.shape === "function" ? schema.shape() : schema.shape;
  if (!record(shape)) return {};

  const defaults: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(shape)) {
    // Optional and other wrappers can hide the default on an inner type.
    let current = field;
    while (record(current) && record(current._def)) {
      const definition = current._def;
      if (definition.typeName === "ZodDefault" && typeof definition.defaultValue === "function") {
        defaults[key] = definition.defaultValue();
        break;
      }
      current = definition.innerType;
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

function resolvedProps(
  source: Record<string, unknown>,
  defaults: Record<string, unknown> = {},
  unwrap = (value: unknown) => value,
): Record<string, unknown> {
  const read = (key: string) => unwrap(source[key]);
  const setters = new Map<string, (next: unknown) => void>();
  const has = (key: PropertyKey) => key in source || Object.hasOwn(defaults, key);

  function bindingSetter(key: string) {
    const existing = setters.get(key);
    if (existing) return existing;

    const bindingKey = key[3]!.toLowerCase() + key.slice(4);
    const setter = (next: unknown) => {
      // A retained setter must use the current binding, not the one first read.
      const binding = read(bindingKey);
      if (binding instanceof ResolvedBinding && isWritable(binding)) binding.set(next);
    };
    setters.set(key, setter);
    return setter;
  }

  return new Proxy(Object.create(null) as Record<string, unknown>, {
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

export function createNodeProps(node: ComponentNode, impl: SolidComponentImplementation<any>) {
  // Box values to track replacement per field without proxying core instances.
  let previous = peekValue(node.props);
  const [fields, setFields] = createStore<Record<string, () => unknown>>(
    Object.fromEntries(Object.entries(previous).map(([key, value]) => [key, () => value])),
  );
  subscribe(node.props, (next) => {
    setFields((draft) => {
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

  const defaults = memoize(defaultsCache, impl, () => schemaDefaults(impl.schema));
  return resolvedProps(fields, defaults, (field) =>
    typeof field === "function" ? field() : field,
  );
}
