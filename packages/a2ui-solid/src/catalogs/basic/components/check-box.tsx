import { useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, checks, componentSchema } from "../fields";
import { ValidationMessages } from "../validation-messages";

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
  },
);
