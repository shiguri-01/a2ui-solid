import { TextApi } from "@a2ui/web_core/catalogs/basic/v1";
import DOMPurify from "dompurify";
import { createMemo, Loading, Show } from "solid-js";

import { useA2uiNode, useMarkdownRenderer } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  MarkdownRenderer,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

async function renderMarkdownNodes(renderer: MarkdownRenderer, text: string) {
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
  const role = () =>
    props["@accessibility"]?.label || props["@accessibility"]?.description ? "note" : undefined;

  const markdownNodes = createMemo(() => {
    if (!DOMPurify.isSupported || props.variant === "caption") return undefined;
    const renderer = markdownRenderer();
    const text = props.text;
    return renderer && typeof text === "string" ? renderMarkdownNodes(renderer, text) : undefined;
  });

  return (
    <Show
      when={props.variant === "caption"}
      fallback={
        <span ref={accessibilityTargetRef()} role={role()}>
          <Loading on={[props.text, markdownRenderer()]} fallback={props.text}>
            <Show when={markdownNodes()} fallback={props.text}>
              <span>{markdownNodes()}</span>
            </Show>
          </Loading>
        </span>
      }
    >
      <em ref={accessibilityTargetRef()} role={role()}>
        {props.text}
      </em>
    </Show>
  );
});
