import { For, Show } from "solid-js";

import { useA2uiNode } from "../../renderer";
import type { CommonResolvedComponentProps } from "../../types";

export function ValidationMessages(props: CommonResolvedComponentProps) {
  const { validationErrorsRef } = useA2uiNode();
  return (
    <Show when={props.validationResults?.length}>
      <ul ref={validationErrorsRef()} aria-live="polite" class="a2ui-validation">
        <For each={props.validationResults}>
          {(result) => <li data-severity={result.severity}>{result.message}</li>}
        </For>
      </ul>
    </Show>
  );
}
