import { CardApi } from "@a2ui/web_core/catalogs/basic/v1";

import { A2uiNode, useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type { A2uiChildRef, ResolveSolidProps, SolidComponentImplementation } from "../../../types";

export const A2uiCard: SolidComponentImplementation<ResolveSolidProps<{ child: A2uiChildRef }>> =
  createComponentImplementation(CardApi, (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <div
        ref={accessibilityTargetRef}
        class="a2ui-card"
        role={props["@accessibility"]?.label ? "region" : undefined}
      >
        <A2uiNode node={props.child} />
      </div>
    );
  });
