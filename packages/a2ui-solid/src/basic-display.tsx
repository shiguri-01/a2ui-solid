import { sanitizeMediaUrl } from "@a2ui/web_core";
import { createEffect, createMemo, createSignal, createUniqueId, For, Show } from "solid-js";

import { arrayOf, basicComponent, choices, componentSchema } from "./basic-fields";
import { Span, Em, Img, Svg, Path, Video, Audio, Div, Button, Hr } from "./elements";
import { A2uiNode, flexAlignment, renderable, useA2uiNode, useMarkdownRenderer } from "./render";
import { a2ui, commonRef, field, record } from "./schema";

const textSchema = componentSchema({
  text: a2ui.dynamicString(),
  variant: a2ui.optional(choices("body", "caption"), "body"),
});

export const A2uiText = basicComponent("Text", textSchema, (props) => {
  const markdownRenderer = useMarkdownRenderer();
  const { accessibilityTargetRef } = useA2uiNode();
  const [html, setHtml] = createSignal<string>();
  const role = () =>
    props["@accessibility"]?.label || props["@accessibility"]?.description ? "note" : undefined;
  createEffect(
    () => ({
      text: props.text,
      renderer: props.variant === "caption" ? undefined : markdownRenderer(),
    }),
    ({ text, renderer }) => {
      setHtml(undefined);
      if (!renderer || typeof text !== "string") return;
      let active = true;
      try {
        void renderer(text).then(
          (value) => {
            if (active) setHtml(value);
          },
          () => {
            /* Keep the plain text when markdown rendering fails. */
          },
        );
      } catch {
        return;
      }
      return () => {
        active = false;
      };
    },
  );
  return (
    <Show
      when={props.variant === "caption"}
      fallback={
        <Span ref={accessibilityTargetRef} role={role()}>
          <Show when={html() !== undefined} fallback={props.text}>
            {/* oxlint-disable-next-line solid/no-innerhtml -- MarkdownRenderer supplies sanitized HTML. */}
            <Span innerHTML={html()} />
          </Show>
        </Span>
      }
    >
      <Em ref={accessibilityTargetRef} role={role()}>
        {props.text}
      </Em>
    </Show>
  );
});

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

export const A2uiVideo = basicComponent(
  "Video",
  componentSchema({
    url: a2ui.dynamicString(),
    posterUrl: a2ui.optional(a2ui.dynamicString()),
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <Video
        ref={accessibilityTargetRef}
        controls
        src={sanitizeMediaUrl(props.url)}
        poster={sanitizeMediaUrl(props.posterUrl)}
      />
    );
  },
);

export const A2uiAudioPlayer = basicComponent(
  "AudioPlayer",
  componentSchema({
    url: a2ui.dynamicString(),
    description: a2ui.optional(a2ui.dynamicString()),
  }),
  (props) => {
    const id = createUniqueId();
    const { accessibilityTargetRef } = useA2uiNode();
    return (
      <>
        <Audio
          ref={accessibilityTargetRef}
          controls
          src={sanitizeMediaUrl(props.url)}
          aria-labelledby={!props["@accessibility"]?.label && props.description ? id : undefined}
        />
        <Show when={props.description}>
          <Span id={id}>{props.description}</Span>
        </Show>
      </>
    );
  },
);

const align = a2ui.optional(choices("start", "center", "end", "stretch"), "stretch");
const flexSchema = componentSchema({
  children: a2ui.childList(),
  align,
  justify: a2ui.optional(
    choices("start", "center", "end", "spaceBetween", "spaceAround", "spaceEvenly", "stretch"),
    "start",
  ),
});

function flexComponent(name: "Row" | "Column") {
  return basicComponent(name, flexSchema, (props) => (
    <For each={props.children}>{(node) => <A2uiNode node={node} />}</For>
  ));
}

export const A2uiRow = flexComponent("Row");
export const A2uiColumn = flexComponent("Column");

export const A2uiList = basicComponent(
  "List",
  componentSchema({
    children: a2ui.childList(),
    direction: a2ui.optional(choices("vertical", "horizontal"), "vertical"),
    align,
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

export const A2uiTabs = basicComponent(
  "Tabs",
  componentSchema({
    tabs: arrayOf(a2ui.object({ title: a2ui.dynamicString(), child: a2ui.child() }), 1),
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    const [selected, setSelected] = createSignal(0);
    const id = createUniqueId();
    const panelId = id + "-panel";
    const active = createMemo(() => Math.max(0, Math.min(selected(), props.tabs.length - 1)));
    createEffect(active, (index) => {
      setSelected(index);
    });
    return (
      <>
        <Div ref={accessibilityTargetRef} role="tablist">
          <For each={props.tabs} keyed={false}>
            {(tab, index) => (
              <Button
                type="button"
                role="tab"
                id={id + "-" + index}
                aria-selected={String(index === active()) as "true" | "false"}
                aria-controls={panelId}
                tabindex={index === active() ? 0 : -1}
                onClick={() => setSelected(index)}
                onKeyDown={(event) => {
                  const length = props.tabs.length;
                  const next =
                    event.key === "ArrowRight"
                      ? (index + 1) % length
                      : event.key === "ArrowLeft"
                        ? (index + length - 1) % length
                        : event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? length - 1
                            : undefined;
                  if (next === undefined) return;
                  event.preventDefault();
                  setSelected(next);
                  event.currentTarget.ownerDocument.getElementById(id + "-" + next)?.focus();
                }}
              >
                {tab().title}
              </Button>
            )}
          </For>
        </Div>
        <Div role="tabpanel" id={panelId} aria-labelledby={id + "-" + active()} tabindex={0}>
          <A2uiNode node={props.tabs[active()]?.child} />
        </Div>
      </>
    );
  },
);

export const A2uiModal = basicComponent(
  "Modal",
  componentSchema({
    trigger: a2ui.child(),
    content: a2ui.child(),
  }),
  (props) => {
    const { accessibilityTargetRef } = useA2uiNode();
    const [open, setOpen] = createSignal(false);
    return (
      <>
        <Show
          when={props.trigger?.type === "Button"}
          fallback={
            <Button type="button" onClick={() => setOpen(true)}>
              <A2uiNode node={props.trigger} />
            </Button>
          }
        >
          <Div onClick={() => setOpen(true)}>
            <A2uiNode node={props.trigger} />
          </Div>
        </Show>
        <Show when={open()}>
          <Div
            class="a2ui-modal-backdrop"
            style={{
              position: "fixed",
              inset: 0,
              display: "grid",
              "place-items": "center",
              "background-color": "rgb(0 0 0 / 40%)",
              "z-index": 1,
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <Div
              ref={accessibilityTargetRef}
              role="dialog"
              aria-modal="true"
              style={{ background: "Canvas", color: "CanvasText", padding: "1rem" }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setOpen(false);
              }}
            >
              <Button type="button" aria-label="Close" onClick={() => setOpen(false)}>
                ×
              </Button>
              <A2uiNode node={props.content} />
            </Div>
          </Div>
        </Show>
      </>
    );
  },
);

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
