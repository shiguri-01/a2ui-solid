import { DividerApi } from "@a2ui/web_core/catalogs/basic/v1";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type { ResolveSolidProps, SolidComponentImplementation } from "../../../types";

export const A2uiDivider: SolidComponentImplementation<
  ResolveSolidProps<{ axis?: "horizontal" | "vertical" }>
> = createComponentImplementation(DividerApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  return (
    <hr
      ref={accessibilityTargetRef}
      aria-orientation={props.axis === "vertical" ? "vertical" : undefined}
      style={props.axis === "vertical" ? { height: "100%", width: "0" } : undefined}
    />
  );
});
