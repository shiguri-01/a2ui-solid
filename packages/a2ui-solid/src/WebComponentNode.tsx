import type { ComponentNode, MarkdownRenderer } from "@a2ui/web_core";
import {
  A2uiController,
  A2uiLitElement,
  type A2uiWebComponentElement,
  isWebComponentImplementation,
  registerUniversalElement,
} from "@a2ui/web_core/universal";
import { dynamic, type JSX } from "@solidjs/web";
import { createEffect, createMemo, onCleanup, untrack } from "solid-js";

import { type HostOwner, markSolidRendered } from "./host-registry";
import { MARKDOWN_LIT_CONTEXT, useEffectiveMarkdownRenderer } from "./markdown-hosts";

// Internal fields on `A2uiLitElement` cleared after controller disposal so
// re-attachment cleanly constructs a fresh controller.
interface ControllableElement {
  _controller?: A2uiController;
  _controllerContext?: unknown;
  _controllerNode?: unknown;
}

interface ContextRequestEventLike extends Event {
  readonly context?: unknown;
  readonly callback?: (value: MarkdownRenderer | undefined, unsubscribe?: () => void) => void;
}

function disposeElementControllers(root: Element): void {
  const stack: ParentNode[] = [root];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current instanceof A2uiLitElement) {
      const controller = current.controller;
      if (controller instanceof A2uiController) {
        current.removeController(controller);
        controller.dispose();
        const internal = current as unknown as ControllableElement;
        internal._controller = undefined;
        internal._controllerContext = undefined;
        internal._controllerNode = undefined;
      }
    }
    if (current instanceof Element && current.shadowRoot) {
      stack.push(current.shadowRoot);
    }
    for (const child of current.children) {
      stack.push(child);
    }
  }
}

/**
 * Renders a node as its implementation's custom element: defines the element if
 * needed, marks Solid ownership before assigning `node`, scopes Lit Markdown
 * context requests to this subtree, and disposes Lit controllers when detached.
 */
export function WebComponentNode(props: {
  node: ComponentNode;
  owner?: HostOwner;
  children?: JSX.Element;
}): JSX.Element {
  const markdownRenderer = useEffectiveMarkdownRenderer();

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
  const onContextRequest = markdownRenderer
    ? (event: Event) => {
        const req = event as ContextRequestEventLike;
        if (req.context !== MARKDOWN_LIT_CONTEXT || typeof req.callback !== "function") return;
        req.stopPropagation();
        req.callback(markdownRenderer);
      }
    : undefined;

  const setRef = (element: Element) => {
    const wcEl = element as A2uiWebComponentElement;
    el = wcEl;
    if (onContextRequest) {
      wcEl.addEventListener("context-request", onContextRequest);
    }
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
    if (onContextRequest) {
      element.removeEventListener("context-request", onContextRequest);
    }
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
