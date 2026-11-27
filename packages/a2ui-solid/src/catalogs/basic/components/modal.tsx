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
  let dialog: HTMLDialogElement | undefined;
  const interactive = () =>
    Boolean(props.trigger?.type && interactiveTypes.has(props.trigger.type));

  function dialogRef() {
    const registerTarget = accessibilityTargetRef();
    return (element: HTMLDialogElement) => {
      dialog = element;
      registerTarget(element);
    };
  }

  createEffect(open, (isOpen) => {
    if (isOpen && dialog?.isConnected) dialog.showModal();
  });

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
        <dialog
          ref={dialogRef()}
          style={{ background: "Canvas", color: "CanvasText", border: 0, padding: 0 }}
          onClose={() => {
            dialog = undefined;
            setOpen(false);
          }}
          onClick={(event) => {
            // Fallback for Safari, which lacks closedby="any".
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div style={{ padding: "1rem" }}>
            <button type="button" aria-label="Close" onClick={() => dialog?.close()}>
              ×
            </button>
            <A2uiNode node={props.content} />
          </div>
        </dialog>
      </Show>
    </>
  );
});
