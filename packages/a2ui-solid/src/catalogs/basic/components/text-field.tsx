import { TextFieldApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createUniqueId, Show } from "solid-js";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";
import { ValidationMessages } from "../validation-messages";

export const A2uiTextField: SolidComponentImplementation<
  ResolveSolidProps<{
    label: A2uiDynamicString;
    value: A2uiDynamicString;
    placeholder?: A2uiDynamicString;
    variant?: "longText" | "number" | "shortText" | "obscured";
  }>
> = createComponentImplementation(TextFieldApi, (props) => {
  const id = createUniqueId();
  const { accessibilityTargetRef } = useA2uiNode();
  const inputType = () =>
    props.variant === "obscured" ? "password" : props.variant === "number" ? "number" : "text";
  const input = (event: InputEvent & { currentTarget: HTMLInputElement | HTMLTextAreaElement }) =>
    props.setValue(event.currentTarget.value);

  return (
    <>
      <label for={id}>{props.label}</label>
      <Show
        when={props.variant === "longText"}
        fallback={
          <input
            id={id}
            ref={accessibilityTargetRef()}
            type={inputType()}
            value={props.value ?? ""}
            placeholder={props.placeholder}
            onInput={input}
          />
        }
      >
        <textarea
          id={id}
          ref={accessibilityTargetRef()}
          value={props.value ?? ""}
          placeholder={props.placeholder}
          onInput={input}
        />
      </Show>
      <ValidationMessages validationResults={props.validationResults} />
    </>
  );
});
