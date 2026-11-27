import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";

import { Button, Div, Input, Label, Span, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import {
  arrayOf,
  basicComponent,
  booleanField,
  checks,
  choices,
  componentSchema,
  stringField,
} from "../fields";
import { ValidationMessages } from "../validation-messages";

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
