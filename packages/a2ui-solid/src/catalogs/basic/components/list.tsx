import { For } from "solid-js";

import { A2uiNode, Div, flexAlignment, renderable, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { alignField, basicComponent, choices, componentSchema } from "../fields";

export const A2uiList = basicComponent(
  "List",
  componentSchema({
    children: a2ui.childList(),
    direction: a2ui.optional(choices("vertical", "horizontal"), "vertical"),
    align: alignField,
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <Div
        ref={accessibilityTargetRef}
        role="list"
        style={{
          display: "flex",
          "flex-direction": props.direction === "horizontal" ? "row" : "column",
          "align-items": flexAlignment(props.align),
        }}
      >
        <For each={props.children?.filter(renderable)}>
          {(node) => (
            <Div role="listitem">
              <A2uiNode node={node} />
            </Div>
          )}
        </For>
      </Div>
    );
  },
);
