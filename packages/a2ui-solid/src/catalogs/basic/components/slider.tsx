import { createUniqueId, Show } from "solid-js";

import { Input, Label, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, checks, componentSchema, numberField, positiveInteger } from "../fields";
import { ValidationMessages } from "../validation-messages";

export const A2uiSlider = basicComponent(
  "Slider",
  componentSchema({
    label: a2ui.optional(a2ui.dynamicString()),
    value: a2ui.dynamicNumber(),
    min: a2ui.optional(numberField, 0),
    max: numberField,
    steps: a2ui.optional(positiveInteger),
    "@checks": checks,
  }),
  (props) => {
    const id = createUniqueId();
    const { accessibilityTargetRef } = useA2uiNode();
    const step = () =>
      props.steps && props.max > props.min ? (props.max - props.min) / props.steps : undefined;
    return (
      <>
        <Show when={props.label}>
          <Label for={id}>{props.label}</Label>
        </Show>
        <Input
          id={id}
          type="range"
          ref={accessibilityTargetRef}
          min={props.min}
          max={props.max}
          step={step()}
          value={props.value ?? props.min}
          onInput={(event) => props.setValue(event.currentTarget.valueAsNumber)}
        />
        <ValidationMessages validationResults={props.validationResults} />
      </>
    );
  },
);
