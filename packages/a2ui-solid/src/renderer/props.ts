import { isComponentNode, isWritable, PLACEHOLDER_TYPE, ResolvedBinding } from "@a2ui/web_core";

import { isSolidComponentImplementation, record } from "../schema";
import type { ComponentNode, SolidComponentImplementation } from "../types";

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
  if (value === "start" || value === "end") return "flex-" + value;
  return value.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
}

export function staticDefaults(impl: SolidComponentImplementation<any>): Record<string, unknown> {
  const schema = "jsonSchema" in impl ? impl.jsonSchema : undefined;
  if (!record(schema) || !record(schema.properties)) return {};
  return Object.fromEntries(
    Object.entries(schema.properties).flatMap(([key, property]) =>
      record(property) && Object.hasOwn(property, "default") ? [[key, property.default]] : [],
    ),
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

export function resolvedProps(
  source: Record<string, unknown>,
  defaults: Record<string, unknown> = {},
  boxed = false,
): Record<string, unknown> {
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
