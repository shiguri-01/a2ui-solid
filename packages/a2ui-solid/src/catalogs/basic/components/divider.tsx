import { Hr, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, choices, componentSchema } from "../fields";

export const A2uiDivider = basicComponent(
  "Divider",
  componentSchema({
    axis: a2ui.optional(choices("horizontal", "vertical"), "horizontal"),
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <Hr
        ref={accessibilityTargetRef}
        aria-orientation={props.axis === "vertical" ? "vertical" : undefined}
        style={props.axis === "vertical" ? { height: "100%", width: "0" } : undefined}
      />
    );
  },
);
