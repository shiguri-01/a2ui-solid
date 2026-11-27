import { createSignal, Show } from "solid-js";

import { A2uiNode, Button, Div, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, componentSchema } from "../fields";

export const A2uiModal = basicComponent(
  "Modal",
  componentSchema({
    trigger: a2ui.child(),
    content: a2ui.child(),
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    const [open, setOpen] = createSignal(false);
    return (
      <>
        <Show
          when={props.trigger?.type === "Button"}
          fallback={
            <Button type="button" onClick={() => setOpen(true)}>
              <A2uiNode node={props.trigger} />
            </Button>
          }
        >
          <Div onClick={() => setOpen(true)}>
            <A2uiNode node={props.trigger} />
          </Div>
        </Show>
        <Show when={open()}>
          <Div
            class="a2ui-modal-backdrop"
            style={{
              position: "fixed",
              inset: 0,
              display: "grid",
              "place-items": "center",
              "background-color": "rgb(0 0 0 / 40%)",
              "z-index": 1,
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <Div
              ref={accessibilityTargetRef}
              role="dialog"
              aria-modal="true"
              style={{ background: "Canvas", color: "CanvasText", padding: "1rem" }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setOpen(false);
              }}
            >
              <Button type="button" aria-label="Close" onClick={() => setOpen(false)}>
                ×
              </Button>
              <A2uiNode node={props.content} />
            </Div>
          </Div>
        </Show>
      </>
    );
  },
);
