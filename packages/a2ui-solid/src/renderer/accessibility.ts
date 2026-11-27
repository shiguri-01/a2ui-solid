import { type Accessor, createEffect, createSignal } from "solid-js";

import type { ComponentNode, ResolvedAccessibility } from "../types";

function elementRef<T extends Element>(onRegister?: (element: T) => void) {
  const [current, setCurrent] = createSignal<T>();
  const ref = (element: T) => {
    onRegister?.(element);
    setCurrent(() => element);
  };
  return [current, ref] as const;
}

function setAria(element: Element, name: string, value: string | undefined) {
  if (value === undefined) element.removeAttribute(name);
  else element.setAttribute(name, value);
}

export function useAccessibility(
  node: ComponentNode,
  accessibility: Accessor<ResolvedAccessibility | undefined>,
  invalid: Accessor<boolean>,
) {
  const [host, hostRef] = elementRef<HTMLElement>();
  const [target, accessibilityTargetRef] = elementRef<Element>();
  const [errors, validationErrorsRef] = elementRef<HTMLElement>((element) => {
    element.id ||= node.id + "-errors";
  });
  let labelledElement: Element | undefined;
  let originalLabel: string | undefined;
  let originalDescription: string | undefined;
  let validationId: string | undefined;
  let fallbackRole = false;

  createEffect(
    () => ({
      host: host(),
      target: target(),
      errorId: errors()?.id,
      attributes: accessibility(),
      invalid: invalid(),
    }),
    (state) => {
      if (!state.host) return;
      const { host, target, attributes } = state;
      const element = target ?? host;
      const hidden = attributes?.hidden;
      setAria(host, "aria-live", attributes?.live);
      setAria(host, "aria-hidden", hidden === undefined ? undefined : String(!!hidden));
      host.toggleAttribute("inert", !!hidden);
      host.inert = !!hidden;

      if (element !== labelledElement) {
        labelledElement = element;
        originalLabel = element.getAttribute("aria-label") ?? undefined;
        originalDescription = element.getAttribute("aria-description") ?? undefined;
        validationId = undefined;
      }
      setAria(element, "aria-label", attributes?.label ?? originalLabel);
      setAria(element, "aria-description", attributes?.description ?? originalDescription);
      setAria(element, "aria-invalid", state.invalid ? "true" : undefined);
      if (target) {
        host.removeAttribute("aria-label");
        host.removeAttribute("aria-description");
      }

      if (!target && (attributes?.label || attributes?.description)) {
        if (!host.hasAttribute("role")) {
          host.setAttribute("role", "group");
          fallbackRole = true;
        }
      } else if (fallbackRole && host.getAttribute("role") === "group") {
        host.removeAttribute("role");
        fallbackRole = false;
      }

      const nextId = state.invalid ? state.errorId : undefined;
      if (validationId || nextId) {
        const tokens = new Set(
          (element.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean),
        );
        if (validationId) tokens.delete(validationId);
        if (nextId) tokens.add(nextId);
        setAria(element, "aria-describedby", tokens.size ? [...tokens].join(" ") : undefined);
        validationId = nextId;
      }
    },
  );
  return { hostRef, accessibilityTargetRef, validationErrorsRef };
}
