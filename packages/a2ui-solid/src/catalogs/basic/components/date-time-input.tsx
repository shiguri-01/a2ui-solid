import { DateTimeInputApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createEffect, createSignal, createUniqueId, Show } from "solid-js";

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
  const combined = () => props.enableDate && props.enableTime;
  const [draftTime, setDraftTime] = createSignal("");

  createEffect(
    () => props.value,
    () => {
      setDraftTime("");
    },
  );

  const write = (type: "date" | "time", value: string) => {
    if (!combined()) {
      props.setValue(value);
      return;
    }
    if (type === "time") setDraftTime(value);
    const date = type === "date" ? value : datePart(props.value);
    const time = type === "time" ? value : timePart(props.value) || draftTime();
    if (type === "time" && !date) return;
    props.setValue(date && time ? `${date}T${time}:00` : date);
  };

  return (
    <>
      <Show when={props.label}>
        <label id={`${id}-label`} for={id}>
          {props.label}
        </label>
      </Show>
      <Show
        when={combined()}
        fallback={
          <Show
            when={props.enableTime}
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
            <input
              id={id}
              type="time"
              ref={accessibilityTargetRef()}
              value={timePart(props.value)}
              min={timePart(props.min) || undefined}
              max={timePart(props.max) || undefined}
              onChange={(event) => write("time", event.currentTarget.value)}
            />
          </Show>
        }
      >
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
            value={timePart(props.value) || draftTime()}
            min={
              datePart(props.min) === datePart(props.value)
                ? timePart(props.min) || undefined
                : undefined
            }
            max={
              datePart(props.max) === datePart(props.value)
                ? timePart(props.max) || undefined
                : undefined
            }
            onChange={(event) => write("time", event.currentTarget.value)}
          />
        </div>
      </Show>
      <ValidationMessages validationResults={props.validationResults} />
    </>
  );
});
