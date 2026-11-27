import { ListApi } from "@a2ui/web_core/catalogs/basic/v1";
import { For } from "solid-js";

import { A2uiNode, flexAlignment, renderable, useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiChildListRef,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

export const A2uiList: SolidComponentImplementation<
  ResolveSolidProps<{
    children: A2uiChildListRef;
    direction?: "vertical" | "horizontal";
    align?: "start" | "center" | "end" | "stretch";
  }>
> = createComponentImplementation(ListApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  return (
    <div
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
          <div role="listitem">
            <A2uiNode node={node} />
          </div>
        )}
      </For>
    </div>
  );
});
