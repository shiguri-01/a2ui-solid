import { SliderApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createUniqueId, Show } from "solid-js";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicNumber,
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";
import { ValidationMessages } from "../validation-messages";

export const A2uiSlider: SolidComponentImplementation<
  ResolveSolidProps<{
    label?: A2uiDynamicString;
    value: A2uiDynamicNumber;
    min?: number;
    max: number;
    steps?: number;
  }>
> = createComponentImplementation(SliderApi, (props) => {
  const id = createUniqueId();
  const { accessibilityTargetRef } = useA2uiNode();
  const min = () => props.min ?? 0;
  const step = () =>
    props.steps && props.max > min() ? (props.max - min()) / props.steps : undefined;
  return (
    <>
      <Show when={props.label}>
        <label for={id}>{props.label}</label>
      </Show>
      <input
        id={id}
        type="range"
        ref={accessibilityTargetRef}
        min={min()}
        max={props.max}
        step={step()}
        value={props.value ?? min()}
        onInput={(event) => {
          const next = event.currentTarget.valueAsNumber;
          if (Number.isFinite(next)) props.setValue(next);
        }}
      />
      <ValidationMessages validationResults={props.validationResults} />
    </>
  );
});
