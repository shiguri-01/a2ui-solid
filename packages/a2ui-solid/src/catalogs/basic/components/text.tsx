import { TextApi } from "@a2ui/web_core/catalogs/basic/v1";
import DOMPurify from "dompurify";
import { createEffect, createSignal, Show } from "solid-js";

import { useA2uiNode, useMarkdownRenderer } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  MarkdownRenderer,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

async function renderMarkdownNodes(renderer: MarkdownRenderer, text: string) {
  if (!DOMPurify.isSupported) return undefined;
  try {
    const fragment = DOMPurify.sanitize(await renderer(text), { RETURN_DOM_FRAGMENT: true });
    return Array.from(fragment.childNodes);
  } catch {
    return undefined;
  }
}

export const A2uiText: SolidComponentImplementation<
  ResolveSolidProps<{
    text: A2uiDynamicString;
    variant?: "body" | "caption";
  }>
> = createComponentImplementation(TextApi, (props) => {
  const markdownRenderer = useMarkdownRenderer();
  const { accessibilityTargetRef } = useA2uiNode();
  const [markdownNodes, setMarkdownNodes] = createSignal<ChildNode[]>();
  const role = () =>
    props["@accessibility"]?.label || props["@accessibility"]?.description ? "note" : undefined;

  createEffect(
    () => ({
      text: props.text,
      renderer: props.variant === "caption" ? undefined : markdownRenderer(),
    }),
    ({ text, renderer }) => {
      setMarkdownNodes(undefined);
      if (!renderer || typeof text !== "string") return;
      let active = true;
      void renderMarkdownNodes(renderer, text).then((nodes) => {
        if (active) setMarkdownNodes(nodes);
      });
      return () => {
        active = false;
      };
    },
  );

  return (
    <Show
      when={props.variant === "caption"}
      fallback={
        <span ref={accessibilityTargetRef()} role={role()}>
          <Show when={markdownNodes()} fallback={props.text}>
            <span>{markdownNodes()}</span>
          </Show>
        </span>
      }
    >
      <em ref={accessibilityTargetRef()} role={role()}>
        {props.text}
      </em>
    </Show>
  );
});
