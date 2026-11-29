import { type Accessor, createEffect, createSignal, onCleanup } from "solid-js";

import { record } from "../schema/standard";
import type { ComponentNode, ResolvedAccessibility } from "../types";

export function readAccessibility(value: unknown): ResolvedAccessibility | undefined {
  if (!record(value)) return undefined;
  const { label, description, live, hidden } = value;
  return {
    label: typeof label === "string" ? label : undefined,
    description: typeof description === "string" ? description : undefined,
    live: live === "off" || live === "polite" || live === "assertive" ? live : undefined,
    hidden: typeof hidden === "boolean" ? hidden : undefined,
  };
}

export function ariaBoolean(value: boolean | undefined): "true" | "false" | undefined {
  if (value === undefined) return undefined;
  return value ? "true" : "false";
}

function elementRef<T extends Element>(initialize?: (element: T) => void) {
  const [current, setCurrent] = createSignal<T>();
  let active: symbol | undefined;
  function register(element: T, registration: symbol) {
    active = registration;
    initialize?.(element);
    setCurrent(() => element);
  }
  function ref(element: T): void;
  function ref(): (element: T) => void;
  function ref(element?: T) {
    const registration = Symbol();
    if (element) return register(element, registration);
    onCleanup(() => {
      if (active !== registration) return;
      active = undefined;
      setCurrent(undefined);
    });
    return (element: T) => register(element, registration);
  }
  return [current, ref] as const;
}

export function useAccessibility(
  node: ComponentNode,
  accessibility: Accessor<ResolvedAccessibility | undefined>,
  invalid: Accessor<boolean>,
) {
  const [target, accessibilityTargetRef] = elementRef<Element>();
  const [errors, validationErrorsRef] = elementRef<HTMLElement>((element) => {
    element.id ||= `${node.id}-errors`;
  });

  createEffect(
    () => ({ target: target(), attrs: accessibility(), errors: errors(), invalid: invalid() }),
    ({ target, attrs, errors, invalid }) => {
      if (!target) return;
      const errorId = invalid ? errors?.id : undefined;
      const attributes = {
        "aria-label": attrs?.label,
        "aria-description": attrs?.description,
        "aria-invalid": invalid ? "true" : undefined,
      };
      const previous = Object.entries(attributes).flatMap(([name, value]) => {
        if (value === undefined) return [];
        const original = target.getAttribute(name);
        target.setAttribute(name, value);
        return [[name, original, value] as const];
      });
      const tokens = new Set(target.getAttribute("aria-describedby")?.match(/\S+/g));
      const added = errorId && !tokens.has(errorId);
      if (added) target.setAttribute("aria-describedby", [...tokens, errorId].join(" "));
      return () => {
        for (const [name, original, applied] of previous) {
          if (target.getAttribute(name) !== applied) continue;
          if (original === null) target.removeAttribute(name);
          else target.setAttribute(name, original);
        }
        if (added) {
          const remaining = target
            .getAttribute("aria-describedby")
            ?.match(/\S+/g)
            ?.filter((token) => token !== errorId);
          if (remaining?.length) target.setAttribute("aria-describedby", remaining.join(" "));
          else target.removeAttribute("aria-describedby");
        }
      };
    },
  );

  return { target, accessibilityTargetRef, validationErrorsRef };
}
