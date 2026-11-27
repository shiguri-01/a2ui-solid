import { sanitizeMediaUrl } from "@a2ui/web_core";
import { ImageApi } from "@a2ui/web_core/catalogs/basic/v1";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

export const A2uiImage: SolidComponentImplementation<
  ResolveSolidProps<{
    url: A2uiDynamicString;
    description?: A2uiDynamicString;
    fit?: "contain" | "cover" | "fill" | "none" | "scaleDown";
    variant?: "icon" | "avatar" | "smallFeature" | "mediumFeature" | "largeFeature" | "header";
  }>
> = createComponentImplementation(ImageApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  return (
    <img
      ref={accessibilityTargetRef}
      class={`a2ui-image a2ui-image-${props.variant}`}
      src={sanitizeMediaUrl(props.url)}
      alt={props["@accessibility"]?.label ?? props.description ?? ""}
      style={{ "object-fit": props.fit === "scaleDown" ? "scale-down" : props.fit }}
    />
  );
});
