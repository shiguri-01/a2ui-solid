import { A2uiNode, Div, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, componentSchema } from "../fields";

export const A2uiCard = basicComponent(
  "Card",
  componentSchema({ child: a2ui.child() }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <Div
        ref={accessibilityTargetRef}
        class="a2ui-card"
        role={props["@accessibility"]?.label ? "region" : undefined}
      >
        <A2uiNode node={props.child} />
      </Div>
    );
  },
);
