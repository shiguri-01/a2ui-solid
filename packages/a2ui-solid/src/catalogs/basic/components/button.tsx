import { A2uiNode, Button, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, checks, choices, componentSchema } from "../fields";
import { ValidationMessages } from "../validation-messages";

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
