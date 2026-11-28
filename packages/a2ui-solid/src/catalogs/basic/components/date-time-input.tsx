import { DateTimeInputApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createSignal, createUniqueId, Match, Show, Switch } from "solid-js";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";
import { ValidationMessages } from "../validation-messages";

function datePart(value: string | undefined) {
  return /^\d{4,}-\d{2}-\d{2}(?=T|$)/.exec(value ?? "")?.[0] ?? "";
}

function timePart(value: string | undefined) {
  return /(?:^|T)(\d{2}:\d{2})(?::|Z|[+-]|$)/.exec(value ?? "")?.[1] ?? "";
}

export const A2uiDateTimeInput: SolidComponentImplementation<
  ResolveSolidProps<{
    label?: A2uiDynamicString;
    value: A2uiDynamicString;
    enableDate?: boolean;
    enableTime?: boolean;
    min?: A2uiDynamicString;
    max?: A2uiDynamicString;
  }>
> = createComponentImplementation(DateTimeInputApi, (props) => {
  const id = createUniqueId();
  const { accessibilityTargetRef } = useA2uiNode();
  const hasDateAndTime = () => props.enableDate && props.enableTime;
  const [timeDraft, setTimeDraft] = createSignal(() => ({
    modelValue: props.value,
    enteredTime: "",
  }));
  const currentTime = () => {
    const { modelValue, enteredTime } = timeDraft();
    return timePart(modelValue) || enteredTime;
  };

  const write = (type: "date" | "time", value: string) => {
    if (!hasDateAndTime()) {
      props.setValue(value);
      return;
    }
    const modelValue = props.value ?? "";
    const modelDate = datePart(modelValue);
    if (type === "date" && value && modelDate && timePart(modelValue)) {
      const modelTimeSuffix = modelValue.slice(modelDate.length);
      props.setValue(value + modelTimeSuffix);
      return;
    }

    if (type === "time") setTimeDraft((draft) => ({ ...draft, enteredTime: value }));
    const date = type === "date" ? value : modelDate;
    const time = type === "time" ? value : currentTime();
    if (type === "time" && !date) return;
    props.setValue(date && time ? `${date}T${time}:00` : date);
  };

  const timeLimitForDate = (limit: string | undefined) => {
    if (datePart(limit) !== datePart(props.value)) return undefined;
    return timePart(limit) || undefined;
  };

  return (
    <>
      <Show when={props.label}>
        <label id={`${id}-label`} for={id}>
          {props.label}
        </label>
      </Show>
      <Switch
        fallback={
          <input
            id={id}
            type="date"
            ref={accessibilityTargetRef()}
            value={datePart(props.value)}
            min={datePart(props.min) || undefined}
            max={datePart(props.max) || undefined}
            onChange={(event) => write("date", event.currentTarget.value)}
          />
        }
      >
        <Match when={hasDateAndTime()}>
          <div
            role="group"
            ref={accessibilityTargetRef()}
            aria-labelledby={
              !props["@accessibility"]?.label && props.label ? `${id}-label` : undefined
            }
          >
            <input
              id={id}
              type="date"
              aria-label="Date"
              value={datePart(props.value)}
              min={datePart(props.min) || undefined}
              max={datePart(props.max) || undefined}
              onChange={(event) => write("date", event.currentTarget.value)}
            />
            <input
              type="time"
              aria-label="Time"
              value={currentTime()}
              min={timeLimitForDate(props.min)}
              max={timeLimitForDate(props.max)}
              onChange={(event) => write("time", event.currentTarget.value)}
            />
          </div>
        </Match>
        <Match when={props.enableTime}>
          <input
            id={id}
            type="time"
            ref={accessibilityTargetRef()}
            value={timePart(props.value)}
            min={timePart(props.min) || undefined}
            max={timePart(props.max) || undefined}
            onChange={(event) => write("time", event.currentTarget.value)}
          />
        </Match>
      </Switch>
      <ValidationMessages validationResults={props.validationResults} />
    </>
  );
});
