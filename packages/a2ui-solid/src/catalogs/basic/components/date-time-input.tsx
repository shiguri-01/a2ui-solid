import { createSignal, createUniqueId, Show } from "solid-js";

import { Div, Input, Label, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, booleanField, checks, componentSchema } from "../fields";
import { ValidationMessages } from "../validation-messages";

function datePart(value: string | undefined) {
  return /^\d{4,}-\d{2}-\d{2}(?=T|$)/.exec(value ?? "")?.[0] ?? "";
}

function timePart(value: string | undefined) {
  return /(?:^|T)(\d{2}:\d{2})(?::|Z|[+-]|$)/.exec(value ?? "")?.[1] ?? "";
}

export const A2uiDateTimeInput = basicComponent(
  "DateTimeInput",
  componentSchema({
    label: a2ui.optional(a2ui.dynamicString()),
    value: a2ui.dynamicString(),
    enableDate: a2ui.optional(booleanField, false),
    enableTime: a2ui.optional(booleanField, false),
    min: a2ui.optional(a2ui.dynamicString()),
    max: a2ui.optional(a2ui.dynamicString()),
    "@checks": checks,
  }),
  (props) => {
    const id = createUniqueId();
    const { accessibilityTargetRef } = useA2uiNode();
    const combined = () => props.enableDate && props.enableTime;
    const [draftTime, setDraftTime] = createSignal("");
    const write = (type: "date" | "time", value: string) => {
      if (!combined()) {
        props.setValue(value);
        return;
      }
      if (type === "time") setDraftTime(value);
      const date = type === "date" ? value : datePart(props.value);
      const time = type === "time" ? value : timePart(props.value) || draftTime();
      if (type === "time" && !date) return;
      props.setValue(date && time ? date + "T" + time + ":00" : date);
    };

    return (
      <>
        <Show when={props.label}>
          <Label id={id + "-label"} for={id}>
            {props.label}
          </Label>
        </Show>
        <Show
          when={combined()}
          fallback={
            <Show
              when={props.enableTime}
              fallback={
                <Input
                  id={id}
                  type="date"
                  ref={accessibilityTargetRef}
                  value={datePart(props.value)}
                  min={datePart(props.min) || undefined}
                  max={datePart(props.max) || undefined}
                  onChange={(event) => write("date", event.currentTarget.value)}
                />
              }
            >
              <Input
                id={id}
                type="time"
                ref={accessibilityTargetRef}
                value={timePart(props.value)}
                min={timePart(props.min) || undefined}
                max={timePart(props.max) || undefined}
                onChange={(event) => write("time", event.currentTarget.value)}
              />
            </Show>
          }
        >
          <Div
            role="group"
            ref={accessibilityTargetRef}
            aria-labelledby={props.label ? id + "-label" : undefined}
          >
            <Input
              id={id}
              type="date"
              aria-label="Date"
              value={datePart(props.value)}
              min={datePart(props.min) || undefined}
              max={datePart(props.max) || undefined}
              onChange={(event) => write("date", event.currentTarget.value)}
            />
            <Input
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
          </Div>
        </Show>
        <ValidationMessages validationResults={props.validationResults} />
      </>
    );
  },
);
