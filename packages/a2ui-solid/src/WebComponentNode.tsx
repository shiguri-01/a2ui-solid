import type { ComponentNode } from "@a2ui/web_core";
import {
  type A2uiWebComponentElement,
  isWebComponentImplementation,
  registerUniversalElement,
} from "@a2ui/web_core/universal";
import { dynamic, type JSX } from "@solidjs/web";
import { createEffect, createMemo, onCleanup, untrack } from "solid-js";

import { type HostOwner, markSolidRendered } from "./host-registry";

// Structural view of Lit-hosted A2UI elements so controllers can be disposed
// synchronously on detach without waiting for garbage collection.
interface ControllableElement extends Element {
  _controller?: { dispose: () => void };
  _controllerContext?: unknown;
  _controllerNode?: unknown;
  removeController?: (controller: unknown) => void;
}

function disposeElementControllers(root: Element): void {
  const disposeOne = (el: ControllableElement) => {
    if (el._controller) {
      el.removeController?.(el._controller);
      el._controller.dispose();
      el._controller = undefined;
      el._controllerContext = undefined;
      el._controllerNode = undefined;
    }
  };
  disposeOne(root as ControllableElement);
  for (const child of root.querySelectorAll("*")) {
    disposeOne(child as ControllableElement);
  }
}

/**
 * Renders a node as its implementation's custom element: defines the element if
 * needed, marks Solid ownership before assigning `node`, and disposes Lit
 * controllers when detached.
 */
export function WebComponentNode(props: {
  node: ComponentNode;
  owner?: HostOwner;
  children?: JSX.Element;
}): JSX.Element {
  const implementation = createMemo(() => {
    const impl = props.node.impl;
    if (!isWebComponentImplementation(impl)) {
      throw new Error(
        `A2UI catalog entry '${props.node.type}' has no element. A2uiSurface prepares the ` +
          `surface's default and available catalogs; this entry came from another catalog.`,
      );
    }
    registerUniversalElement(impl);
    return impl;
  });

  let el: A2uiWebComponentElement | null = null;

  const setRef = (element: Element) => {
    const wcEl = element as A2uiWebComponentElement;
    el = wcEl;
    untrack(() => {
      // Mark before `node`: a host decides whether to register when it gets one.
      if (props.owner) markSolidRendered(wcEl, props.owner);
      wcEl.node = props.node;
    });
  };

  createEffect(
    () => props.node,
    (node) => {
      if (el) el.node = node;
    },
    { defer: true },
  );

  onCleanup(() => {
    const element = el;
    el = null;
    if (!element) return;
    if (!element.isConnected) {
      disposeElementControllers(element);
    } else {
      queueMicrotask(() => {
        if (!element.isConnected) disposeElementControllers(element);
      });
    }
  });

  const Tag = dynamic(() => implementation().tagName);
  return <Tag ref={setRef}>{props.children}</Tag>;
}
