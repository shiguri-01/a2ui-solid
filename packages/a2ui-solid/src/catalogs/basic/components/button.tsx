import { ButtonApi } from "@a2ui/web_core/catalogs/basic/v1";

import { A2uiNode, useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiAction,
  A2uiChildRef,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";
import { ValidationMessages } from "../validation-messages";

export const A2uiButton: SolidComponentImplementation<
  ResolveSolidProps<{
    child: A2uiChildRef;
    action: A2uiAction;
    variant?: "default" | "primary" | "borderless";
  }>
> = createComponentImplementation(ButtonApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  return (
    <>
      <button
        type="button"
        ref={accessibilityTargetRef}
        class={`a2ui-button a2ui-button-${props.variant}`}
        disabled={props.isValid === false}
        onClick={() => props.action?.()}
      >
        <A2uiNode node={props.child} />
      </button>
      <ValidationMessages validationResults={props.validationResults} />
    </>
  );
});
