import { Show } from "solid-js";

import { Path, Span, Svg, useA2uiNode } from "../../../renderer";
import { commonRef, field, record } from "../../../schema";
import { basicComponent, choices, componentSchema } from "../fields";

const icons = choices(
  "accountCircle",
  "add",
  "arrowBack",
  "arrowForward",
  "attachFile",
  "calendarToday",
  "call",
  "camera",
  "check",
  "close",
  "delete",
  "download",
  "edit",
  "event",
  "error",
  "fastForward",
  "favorite",
  "favoriteOff",
  "folder",
  "help",
  "home",
  "info",
  "locationOn",
  "lock",
  "lockOpen",
  "mail",
  "menu",
  "moreVert",
  "moreHoriz",
  "notificationsOff",
  "notifications",
  "pause",
  "payment",
  "person",
  "phone",
  "photo",
  "play",
  "print",
  "refresh",
  "rewind",
  "search",
  "send",
  "settings",
  "share",
  "shoppingCart",
  "skipNext",
  "skipPrevious",
  "star",
  "starHalf",
  "starOff",
  "stop",
  "upload",
  "visibility",
  "visibilityOff",
  "volumeDown",
  "volumeMute",
  "volumeOff",
  "volumeUp",
  "warning",
);

const iconName = field<string | { svgPath: string }>(
  {
    anyOf: [
      icons["~standard"].jsonSchema.output({ target: "draft-2020-12" }),
      {
        type: "object",
        properties: { svgPath: commonRef("DynamicString") },
        required: ["svgPath"],
        additionalProperties: false,
      },
      commonRef("DataBinding"),
    ],
  },
  (value) => {
    if (typeof value === "string") {
      const result = icons["~standard"].validate(value);
      return !(result instanceof Promise) && !result.issues;
    }
    return record(value) && (Object.hasOwn(value, "svgPath") || typeof value["@path"] === "string");
  },
);

const iconOverrides: Record<string, string> = {
  favoriteOff: "favorite_border",
  starOff: "star_border",
  play: "play_arrow",
  rewind: "fast_rewind",
};

export const A2uiIcon = basicComponent("Icon", componentSchema({ name: iconName }), (props) => {
  const { accessibilityTargetRef } = useA2uiNode();
  const label = () => props["@accessibility"]?.label;
  const svgPath = () => (typeof props.name === "object" ? props.name?.svgPath : undefined);
  const ligature = () =>
    typeof props.name === "string"
      ? (iconOverrides[props.name] ??
        props.name.replace(/[A-Z]/g, (letter) => "_" + letter.toLowerCase()))
      : "";

  return (
    <Show
      when={svgPath()}
      fallback={
        <Span
          ref={accessibilityTargetRef}
          class="material-icons"
          role={label() ? "img" : undefined}
          aria-hidden={label() ? undefined : "true"}
        >
          {ligature()}
        </Span>
      }
    >
      <Svg
        ref={accessibilityTargetRef as (el: Element) => void}
        width="24"
        height="24"
        viewBox="0 0 24 24"
        role={label() ? "img" : undefined}
        aria-hidden={label() ? undefined : "true"}
      >
        <Path d={svgPath()} />
      </Svg>
    </Show>
  );
});
