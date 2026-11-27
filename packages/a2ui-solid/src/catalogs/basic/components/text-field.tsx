import { createUniqueId, Show } from "solid-js";

import { Input, Label, Textarea, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, checks, choices, componentSchema } from "../fields";
import { ValidationMessages } from "../validation-messages";

export const A2uiTextField = basicComponent(
  "TextField",
  componentSchema({
    label: a2ui.dynamicString(),
    value: a2ui.dynamicString(),
    placeholder: a2ui.optional(a2ui.dynamicString()),
    variant: a2ui.optional(choices("longText", "number", "shortText", "obscured"), "shortText"),
    "@checks": checks,
  }),
  (props) => {
    const id = createUniqueId();
    const { accessibilityTargetRef } = useA2uiNode();
    const inputType = () =>
      props.variant === "obscured" ? "password" : props.variant === "number" ? "number" : "text";
    const input = (event: InputEvent & { currentTarget: HTMLInputElement | HTMLTextAreaElement }) =>
      props.setValue(event.currentTarget.value);

    return (
      <>
        <Label for={id}>{props.label}</Label>
        <Show
          when={props.variant === "longText"}
          fallback={
            <Input
              id={id}
              ref={accessibilityTargetRef}
              type={inputType()}
              value={props.value ?? ""}
              placeholder={props.placeholder}
              onInput={input}
            />
          }
        >
          <Textarea
            id={id}
            ref={accessibilityTargetRef}
            value={props.value ?? ""}
            placeholder={props.placeholder}
            onInput={input}
          />
        </Show>
        <ValidationMessages validationResults={props.validationResults} />
      </>
    );
  },
);
