import { IconApi } from "@a2ui/web_core/catalogs/basic/v1";
import { Show } from "solid-js";

import { useA2uiNode } from "../../../renderer";
import { createComponentImplementation } from "../../../schema";
import type {
  A2uiDataBinding,
  A2uiDynamicString,
  ResolveSolidProps,
  SolidComponentImplementation,
} from "../../../types";

const iconOverrides: Record<string, string> = {
  favoriteOff: "favorite_border",
  starOff: "star_border",
  play: "play_arrow",
  rewind: "fast_rewind",
};

export const A2uiIcon: SolidComponentImplementation<
  ResolveSolidProps<{
    name: string | { svgPath: A2uiDynamicString } | A2uiDataBinding;
  }>
> = createComponentImplementation(IconApi, (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  const label = () => props["@accessibility"]?.label;
  const svgPath = () =>
    typeof props.name === "object" && typeof props.name?.svgPath === "string"
      ? props.name.svgPath
      : undefined;
  const ligature = () =>
    typeof props.name === "string"
      ? (iconOverrides[props.name] ??
        props.name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`))
      : "";

  return (
    <Show
      when={svgPath()}
      fallback={
        <span
          ref={accessibilityTargetRef()}
          class="material-icons"
          role={label() ? "img" : undefined}
          aria-hidden={label() ? undefined : "true"}
        >
          {ligature()}
        </span>
      }
    >
      <svg
        ref={accessibilityTargetRef()}
        width="24"
        height="24"
        viewBox="0 0 24 24"
        role={label() ? "img" : undefined}
        aria-hidden={label() ? undefined : "true"}
      >
        <path d={svgPath()} />
      </svg>
    </Show>
  );
});
