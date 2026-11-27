import { ModalApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createEffect, createSignal, Show } from "solid-js";

import { A2uiNode, useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type { A2uiChildRef, ResolveSolidProps, SolidComponentImplementation } from "../../../types";

const interactiveTypes = new Set([
  "Button",
  "TextField",
  "CheckBox",
  "ChoicePicker",
  "Slider",
  "DateTimeInput",
  "Tabs",
  "Modal",
]);

export const A2uiModal: SolidComponentImplementation<
  ResolveSolidProps<{
    trigger: A2uiChildRef;
    content: A2uiChildRef;
  }>
> = createComponentImplementation(ModalApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  const [open, setOpen] = createSignal(false);
  const interactive = () =>
    Boolean(props.trigger?.type && interactiveTypes.has(props.trigger.type));

  createEffect(
    () => open(),
    (isOpen) => {
      if (!isOpen || typeof document === "undefined") return;
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") setOpen(false);
      };
      document.addEventListener("keydown", onKeyDown);
      return () => document.removeEventListener("keydown", onKeyDown);
    },
  );

  return (
    <>
      <div
        role={interactive() ? undefined : "button"}
        tabindex={interactive() ? undefined : 0}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (!interactive() && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <A2uiNode node={props.trigger} />
      </div>
      <Show when={open()}>
        <div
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
          <div
            ref={accessibilityTargetRef()}
            role="dialog"
            aria-modal="true"
            style={{ background: "Canvas", color: "CanvasText", padding: "1rem" }}
          >
            <button type="button" aria-label="Close" onClick={() => setOpen(false)}>
              ×
            </button>
            <A2uiNode node={props.content} />
          </div>
        </div>
      </Show>
    </>
  );
});
