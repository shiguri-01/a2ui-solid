import { For, Show } from "solid-js";

import { Li, Ul, useA2uiNode } from "../../renderer";
import type { CommonResolvedComponentProps } from "../../types";

export function ValidationMessages(props: CommonResolvedComponentProps) {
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
