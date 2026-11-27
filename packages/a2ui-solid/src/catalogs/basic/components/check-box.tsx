import { CheckBoxApi } from "@a2ui/web_core/catalogs/basic/v1";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicBoolean,
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";
import { ValidationMessages } from "../validation-messages";

export const A2uiCheckBox: SolidComponentImplementation<
  ResolveSolidProps<{
    label: A2uiDynamicString;
    value: A2uiDynamicBoolean;
  }>
> = createComponentImplementation(CheckBoxApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  return (
    <>
      <label>
        <input
          type="checkbox"
          ref={accessibilityTargetRef}
          checked={!!props.value}
          onChange={(event) => props.setValue(event.currentTarget.checked)}
        />
        {props.label}
      </label>
      <ValidationMessages validationResults={props.validationResults} />
    </>
  );
});
