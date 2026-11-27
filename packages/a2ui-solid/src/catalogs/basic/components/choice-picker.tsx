import { ChoicePickerApi } from "@a2ui/web_core/catalogs/basic/v1";
import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  A2uiDynamicStringList,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";
import { ValidationMessages } from "../validation-messages";

export const A2uiChoicePicker: SolidComponentImplementation<
  ResolveSolidProps<{
    label?: A2uiDynamicString;
    variant?: "multipleSelection" | "mutuallyExclusive";
    options: Array<{ label: A2uiDynamicString; value: string }>;
    value: A2uiDynamicStringList;
    displayStyle?: "checkbox" | "chips";
    filterable?: boolean;
  }>
> = createComponentImplementation(ChoicePickerApi, (props) => {
  const id = createUniqueId();
  const { accessibilityTargetRef } = useA2uiNode();
  const [filter, setFilter] = createSignal("");
  const multiple = () => props.variant === "multipleSelection";
  const isSelected = (value: string) => props.value?.includes(value) ?? false;
  const options = createMemo(() => {
    const search = props.filterable ? filter().trim().toLowerCase() : "";
    return (props.options ?? []).filter((option) =>
      (option.label ?? "").toLowerCase().includes(search),
    );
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
        <span id={id}>{props.label}</span>
      </Show>
      <Show when={props.filterable}>
        <input
          type="search"
          aria-label="Filter options"
          value={filter()}
          onInput={(event) => setFilter(event.currentTarget.value)}
        />
      </Show>
      <div
        ref={accessibilityTargetRef}
        role={multiple() || props.displayStyle === "chips" ? "group" : "radiogroup"}
        aria-labelledby={!props["@accessibility"]?.label && props.label ? id : undefined}
      >
        <For each={options()} keyed={(option) => option.value}>
          {(option) => (
            <Show
              when={props.displayStyle === "chips"}
              fallback={
                <label>
                  <input
                    type={multiple() ? "checkbox" : "radio"}
                    name={multiple() ? undefined : id}
                    value={option().value}
                    checked={isSelected(option().value)}
                    onChange={(event) => choose(option().value, event.currentTarget.checked)}
                  />
                  {option().label}
                </label>
              }
            >
              <button
                type="button"
                aria-pressed={isSelected(option().value) ? "true" : "false"}
                onClick={() => choose(option().value, !isSelected(option().value))}
              >
                {option().label}
              </button>
            </Show>
          )}
        </For>
      </div>
      <ValidationMessages validationResults={props.validationResults} />
    </>
  );
});
