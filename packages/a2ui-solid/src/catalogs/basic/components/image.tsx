import { sanitizeMediaUrl } from "@a2ui/web_core";

import { Img, useA2uiNode } from "../../../renderer";
import { a2ui } from "../../../schema";
import { basicComponent, choices, componentSchema } from "../fields";

export const A2uiImage = basicComponent(
  "Image",
  componentSchema({
    url: a2ui.dynamicString(),
    description: a2ui.optional(a2ui.dynamicString()),
    fit: a2ui.optional(choices("contain", "cover", "fill", "none", "scaleDown"), "fill"),
    variant: a2ui.optional(
      choices("icon", "avatar", "smallFeature", "mediumFeature", "largeFeature", "header"),
      "mediumFeature",
    ),
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <Img
        ref={accessibilityTargetRef}
        class={`a2ui-image a2ui-image-${props.variant}`}
        src={sanitizeMediaUrl(props.url)}
        alt={props["@accessibility"]?.label ?? props.description ?? ""}
        style={{ "object-fit": props.fit === "scaleDown" ? "scale-down" : props.fit }}
      />
    );
  },
);
