import { createEffect, createSignal, Show } from "solid-js";

import { Em, Span, useA2uiNode, useMarkdownRenderer } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, choices, componentSchema } from "../fields";

const textSchema = componentSchema({
  text: a2ui.dynamicString(),
  variant: a2ui.optional(choices("body", "caption"), "body"),
});

export const A2uiText = basicComponent("Text", textSchema, (props) => {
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
        <Span ref={accessibilityTargetRef} role={role()}>
          <Show when={html() !== undefined} fallback={props.text}>
            {/* oxlint-disable-next-line solid/no-innerhtml -- MarkdownRenderer supplies sanitized HTML. */}
            <Span innerHTML={html()} />
          </Show>
        </Span>
      }
    >
      <Em ref={accessibilityTargetRef} role={role()}>
        {props.text}
      </Em>
    </Show>
  );
});
