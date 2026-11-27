import { TextApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createEffect, createSignal, Show } from "solid-js";

import { useA2uiNode, useMarkdownRenderer } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

export const A2uiText: SolidComponentImplementation<
  ResolveSolidProps<{
    text: A2uiDynamicString;
    variant?: "body" | "caption";
  }>
> = createComponentImplementation(TextApi, (props) => {
  const markdownRenderer = useMarkdownRenderer();
  const { accessibilityTargetRef } = useA2uiNode();
  const [html, setHtml] = createSignal<string>();
  const role = () =>
    props["@accessibility"]?.label || props["@accessibility"]?.description ? "note" : undefined;

  createEffect(
    () => ({
      text: props.text,
      renderer: props.variant === "caption" ? undefined : markdownRenderer(),
    }),
    ({ text, renderer }) => {
      setHtml(undefined);
      if (!renderer || typeof text !== "string") return;
      let active = true;
      try {
        void renderer(text).then(
          (value) => {
            if (active) setHtml(value);
          },
          () => {
            /* Keep the plain text when markdown rendering fails. */
          },
        );
      } catch {
        return;
      }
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
          <Show when={html() !== undefined} fallback={props.text}>
            {/* oxlint-disable-next-line solid/no-innerhtml -- MarkdownRenderer supplies sanitized HTML. */}
            <span innerHTML={html()} />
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
