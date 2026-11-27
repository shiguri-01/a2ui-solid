import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";

import {
  arrayOf,
  basicComponent,
  booleanField,
  checks,
  choices,
  componentSchema,
  numberField,
  positiveInteger,
  stringField,
} from "./basic-fields";
import { Ul, Li, Button, Label, Input, Textarea, Span, Div } from "./elements";
import { A2uiNode, useA2uiNode } from "./render";
import { a2ui } from "./schema";
import type { CommonResolvedComponentProps } from "./types";

function ValidationMessages(props: CommonResolvedComponentProps) {
  const { validationErrorsRef } = useA2uiNode();
  return (
    <Show when={props.validationResults?.length}>
      <Ul ref={validationErrorsRef} aria-live="polite" class="a2ui-validation">
        <For each={props.validationResults}>
          {(result) => <Li data-severity={result.severity}>{result.message}</Li>}
        </For>
      </Ul>
    </Show>
  );
}

export const A2uiButton = basicComponent(
  "Button",
  componentSchema({
    child: a2ui.child(),
    action: a2ui.action(),
    variant: a2ui.optional(choices("default", "primary", "borderless"), "default"),
    "@checks": checks,
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <>
        <Button
          type="button"
          ref={accessibilityTargetRef}
          class={`a2ui-button a2ui-button-${props.variant}`}
          disabled={props.isValid === false}
          onClick={() => props.action?.()}
        >
          <A2uiNode node={props.child} />
        </Button>
        <ValidationMessages validationResults={props.validationResults} />
      </>
    );
  },
);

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

export const A2uiCheckBox = basicComponent(
  "CheckBox",
  componentSchema({
    label: a2ui.dynamicString(),
    value: a2ui.dynamicBoolean(),
    "@checks": checks,
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <>
        <Label>
          <Input
            type="checkbox"
            ref={accessibilityTargetRef}
            checked={!!props.value}
            onChange={(event) => props.setValue(event.currentTarget.checked)}
          />
          {props.label}
        </Label>
        <ValidationMessages validationResults={props.validationResults} />
      </>
    );
  },
);

export const A2uiChoicePicker = basicComponent(
  "ChoicePicker",
  componentSchema({
    label: a2ui.optional(a2ui.dynamicString()),
    variant: a2ui.optional(choices("multipleSelection", "mutuallyExclusive"), "mutuallyExclusive"),
    options: arrayOf(a2ui.object({ label: a2ui.dynamicString(), value: stringField })),
    value: a2ui.dynamicStringList(),
    displayStyle: a2ui.optional(choices("checkbox", "chips"), "checkbox"),
    filterable: a2ui.optional(booleanField, false),
    "@checks": checks,
  }),
  (props) => {
    const id = createUniqueId();
    const { accessibilityTargetRef } = useA2uiNode();
    const [filter, setFilter] = createSignal("");
    const multiple = () => props.variant === "multipleSelection";
    const isSelected = (value: string) => props.value?.includes(value) ?? false;
    const options = createMemo(() => {
      const search = props.filterable ? filter().trim().toLowerCase() : "";
      return props.options.filter((option) => (option.label ?? "").toLowerCase().includes(search));
    });
    const choose = (value: string, selected: boolean) => {
      if (!multiple()) {
        if (selected) props.setValue([value]);
      } else {
        const current = props.value ?? [];
        props.setValue(
          selected ? [...new Set([...current, value])] : current.filter((item) => item !== value),
        );
      }
    };

    return (
      <>
        <Show when={props.label}>
          <Span id={id}>{props.label}</Span>
        </Show>
        <Show when={props.filterable}>
          <Input
            type="search"
            aria-label="Filter options"
            value={filter()}
            onInput={(event) => setFilter(event.currentTarget.value)}
          />
        </Show>
        <Div
          ref={accessibilityTargetRef}
          role={multiple() || props.displayStyle === "chips" ? "group" : "radiogroup"}
          aria-labelledby={props.label ? id : undefined}
        >
          <For each={options()} keyed={false}>
            {(option) => (
              <Show
                when={props.displayStyle === "chips"}
                fallback={
                  <Label>
                    <Input
                      type={multiple() ? "checkbox" : "radio"}
                      name={multiple() ? undefined : id}
                      value={option().value}
                      checked={isSelected(option().value)}
                      onChange={(event) => choose(option().value, event.currentTarget.checked)}
                    />
                    {option().label}
                  </Label>
                }
              >
                <Button
                  type="button"
                  aria-pressed={isSelected(option().value) ? "true" : "false"}
                  onClick={() => choose(option().value, !isSelected(option().value))}
                >
                  {option().label}
                </Button>
              </Show>
            )}
          </For>
        </Div>
        <ValidationMessages validationResults={props.validationResults} />
      </>
    );
  },
);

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
