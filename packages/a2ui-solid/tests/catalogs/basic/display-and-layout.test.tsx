import { Catalog, MessageProcessor, RELAXED_VALIDATION, STRICT_VALIDATION } from "@a2ui/web_core";
import { flush } from "solid-js";
import { describe, expect, it } from "vite-plus/test";

import {
  A2uiSurface,
  BASIC_CATALOG_ID,
  basicCatalog,
  isSolidComponentImplementation,
  type MarkdownRenderer,
  SOLID_BASIC_COMPONENTS,
} from "../../../src";
import { fireClick, mountA2uiSurface, mountJsx } from "../../helpers";

const EXPECTED_V1_BASIC_COMPONENTS = [
  "Text",
  "Image",
  "Icon",
  "Video",
  "AudioPlayer",
  "Row",
  "Column",
  "List",
  "Card",
  "Tabs",
  "Modal",
  "Divider",
  "Button",
  "TextField",
  "CheckBox",
  "ChoicePicker",
  "Slider",
  "DateTimeInput",
] as const;

const EXPECTED_V1_BASIC_FUNCTIONS = [
  "required",
  "regex",
  "length",
  "numeric",
  "email",
  "formatString",
  "formatNumber",
  "formatCurrency",
  "formatDate",
  "pluralize",
  "openUrl",
  "and",
  "or",
  "not",
] as const;

describe("A2UI v1.0 Basic Catalog — catalog structure, display, and layout components", () => {
  describe("Catalog manifest & metadata", () => {
    it("exports all 18 v1.0 Basic Catalog Solid components and all 14 standard functions", () => {
      expect(basicCatalog.id).toBe(BASIC_CATALOG_ID);
      expect(basicCatalog.protocolVersion).toBe("1.0");
      expect([...basicCatalog.components.keys()]).toEqual([...EXPECTED_V1_BASIC_COMPONENTS]);
      expect(SOLID_BASIC_COMPONENTS).toHaveLength(18);

      for (const comp of basicCatalog.components.values()) {
        expect(isSolidComponentImplementation(comp)).toBe(true);
      }

      for (const fnName of EXPECTED_V1_BASIC_FUNCTIONS) {
        expect(basicCatalog.functions.has(fnName)).toBe(true);
      }

      const jsonDoc = basicCatalog.toJson() as Record<string, any>;
      expect(jsonDoc.catalogId).toBe(BASIC_CATALOG_ID);
      expect(jsonDoc.protocolVersion).toBe("1.0");
      expect(Object.keys(jsonDoc.components ?? {})).toEqual([...EXPECTED_V1_BASIC_COMPONENTS]);
      expect(() => Catalog.fromJson(jsonDoc)).not.toThrow();
    });
  });

  describe("Text & surface-scoped Markdown rendering", () => {
    it("renders body and caption variants and escapes literal HTML when no markdownRenderer is configured", () => {
      const { byA2uiId } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["body_txt", "caption_txt"],
                },
                {
                  id: "body_txt",
                  component: "Text",
                  text: "Plain <script>alert(1)</script> text",
                },
                {
                  id: "caption_txt",
                  component: "Text",
                  text: "Subtle caption",
                  variant: "caption",
                },
              ],
            },
          },
        ],
      });

      const bodyHost = byA2uiId("body_txt")!;
      expect(bodyHost.textContent).toContain("Plain <script>alert(1)</script> text");
      expect(bodyHost.querySelector("script")).toBeNull();

      const captionHost = byA2uiId("caption_txt")!;
      expect(captionHost.textContent).toContain("Subtle caption");
      expect(captionHost.querySelector("em")).not.toBeNull();
    });

    it("renders Markdown asynchronously for body text, skips caption variant, and discards stale out-of-order promises", async () => {
      const resolvers = new Map<string, (html: string) => void>();

      const { byA2uiId, send } = mountA2uiSurface({
        markdownRenderer: (md) =>
          new Promise<string>((resolve) => {
            resolvers.set(md, resolve);
          }),
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: { content: "**first**" },
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["md_body", "md_caption"],
                },
                {
                  id: "md_body",
                  component: "Text",
                  text: { "@path": "/content" },
                },
                {
                  id: "md_caption",
                  component: "Text",
                  text: "**not markdown**",
                  variant: "caption",
                },
              ],
            },
          },
        ],
      });

      // Caption variant never calls markdownRenderer
      expect(resolvers.has("**not markdown**")).toBe(false);
      expect(byA2uiId("md_caption")?.textContent).toBe("**not markdown**");

      // Trigger a second update BEFORE the first promise settles
      send([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/content",
            value: "**second**",
          },
        },
      ]);

      // Resolve the newer markdown first, then the stale earlier one
      resolvers.get("**second**")?.("<strong>SECOND</strong>");
      await Promise.resolve();
      flush();
      expect(byA2uiId("md_body")?.querySelector("strong")?.textContent).toBe("SECOND");

      resolvers.get("**first**")?.("<strong>STALE FIRST</strong>");
      await Promise.resolve();
      flush();
      // Stale resolution must NOT overwrite newer content!
      expect(byA2uiId("md_body")?.querySelector("strong")?.textContent).toBe("SECOND");
    });

    it("isolates markdownRenderer per <A2uiSurface> instance without global state leakage", async () => {
      const p1 = new MessageProcessor([basicCatalog]);
      const p2 = new MessageProcessor([basicCatalog]);

      const payload = [
        {
          version: "1.0" as const,
          createSurface: {
            surfaceId: "s",
            catalogId: BASIC_CATALOG_ID,
            components: [{ id: "root", component: "Text", text: "*hello*" }],
          },
        },
      ];
      p1.processMessages(payload);
      p2.processMessages(payload);

      const renderMarkdownA: MarkdownRenderer = (t) =>
        Promise.resolve(`<b class="from-a">${t}</b>`);
      const renderMarkdownB: MarkdownRenderer = (t) =>
        Promise.resolve(`<i class="from-b">${t}</i>`);

      const { container } = mountJsx(() => (
        <div>
          <div class="surface-a">
            <A2uiSurface surface={p1.getSurface("s")} markdownRenderer={renderMarkdownA} />
          </div>
          <div class="surface-b">
            <A2uiSurface surface={p2.getSurface("s")} markdownRenderer={renderMarkdownB} />
          </div>
        </div>
      ));

      await Promise.resolve();
      await Promise.resolve();
      flush();

      expect(container.querySelector(".surface-a b.from-a")?.textContent).toBe("*hello*");
      expect(container.querySelector(".surface-a i.from-b")).toBeNull();
      expect(container.querySelector(".surface-b i.from-b")?.textContent).toBe("*hello*");
      expect(container.querySelector(".surface-b b.from-a")).toBeNull();

      p1.dispose();
      p2.dispose();
    });
  });

  describe("Image, Icon, Video, and AudioPlayer", () => {
    it("renders Image with fit mapping (including scaleDown -> scale-down), alt priority, and URL sanitization", () => {
      const { byA2uiId } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["safe_img", "a11y_img", "unsafe_img", "proto_rel_img"],
                },
                {
                  id: "safe_img",
                  component: "Image",
                  url: "https://example.com/photo.png",
                  description: "Fallback alt text",
                  fit: "scaleDown",
                  variant: "avatar",
                },
                {
                  id: "a11y_img",
                  component: "Image",
                  url: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
                  description: "Description text",
                  "@accessibility": { label: "Explicit A11y Alt" },
                },
                {
                  id: "unsafe_img",
                  component: "Image",
                  url: "javascript:alert('xss')",
                },
                {
                  id: "proto_rel_img",
                  component: "Image",
                  url: "//evil.example.com/tracker.png",
                },
              ],
            },
          },
        ],
      });

      const safeImg = byA2uiId("safe_img")!.querySelector("img")!;
      expect(safeImg.getAttribute("src")).toBe("https://example.com/photo.png");
      expect(safeImg.getAttribute("alt")).toBe("Fallback alt text");
      expect(safeImg.style.objectFit).toBe("scale-down");

      const a11yImg = byA2uiId("a11y_img")!.querySelector("img")!;
      expect(a11yImg.getAttribute("alt")).toBe("Explicit A11y Alt");

      const unsafeImg = byA2uiId("unsafe_img")!.querySelector("img")!;
      expect(unsafeImg.hasAttribute("src")).toBe(false);

      const protoRelImg = byA2uiId("proto_rel_img")!.querySelector("img")!;
      expect(protoRelImg.hasAttribute("src")).toBe(false);
    });

    it("renders Icon as Material ligature (with name overrides) or inline SVG path, handling decorative vs labeled ARIA", () => {
      const { byA2uiId } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: { customPath: "M12 2L2 22h20L12 2z" },
              components: [
                {
                  id: "root",
                  component: "Row",
                  children: ["icon_camel", "icon_override", "icon_svg"],
                },
                {
                  id: "icon_camel",
                  component: "Icon",
                  name: "accountCircle",
                },
                {
                  id: "icon_override",
                  component: "Icon",
                  name: "favoriteOff",
                  "@accessibility": { label: "Unfavorited" },
                },
                {
                  id: "icon_svg",
                  component: "Icon",
                  name: { svgPath: { "@path": "/customPath" } },
                  "@accessibility": { label: "Triangle" },
                },
              ],
            },
          },
        ],
      });

      const camelEl = byA2uiId("icon_camel")!;
      expect(camelEl.textContent).toContain("account_circle");
      // Decorative icon with no label/description hides inner icon from AT
      const decorativeTarget = camelEl.querySelector("[aria-hidden='true']") ?? camelEl;
      expect(decorativeTarget.getAttribute("aria-hidden")).toBe("true");

      const overrideEl = byA2uiId("icon_override")!;
      expect(overrideEl.textContent).toContain("favorite_border");
      const labeledIcon =
        overrideEl.querySelector("[role='img']") ??
        (overrideEl.getAttribute("role") === "img" ? overrideEl : null);
      expect(labeledIcon).not.toBeNull();
      expect(labeledIcon?.getAttribute("aria-label")).toBe("Unfavorited");

      const svgEl = byA2uiId("icon_svg")!.querySelector("svg")!;
      expect(svgEl).not.toBeNull();
      expect(svgEl.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svgEl.querySelector("path")?.getAttribute("d")).toBe("M12 2L2 22h20L12 2z");
      expect(svgEl.getAttribute("role")).toBe("img");
      expect(svgEl.getAttribute("aria-label")).toBe("Triangle");
    });

    it("renders Video with controls and sanitized src & posterUrl", () => {
      const { byA2uiId } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["good_vid", "bad_vid"],
                },
                {
                  id: "good_vid",
                  component: "Video",
                  url: "https://example.com/clip.mp4",
                  posterUrl: "https://example.com/thumb.jpg",
                },
                {
                  id: "bad_vid",
                  component: "Video",
                  url: "javascript:evil()",
                  posterUrl: "javascript:evilPoster()",
                },
              ],
            },
          },
        ],
      });

      const goodVideo = byA2uiId("good_vid")!.querySelector("video")!;
      expect(goodVideo.controls).toBe(true);
      expect(goodVideo.getAttribute("src")).toBe("https://example.com/clip.mp4");
      expect(goodVideo.getAttribute("poster")).toBe("https://example.com/thumb.jpg");

      const badVideo = byA2uiId("bad_vid")!.querySelector("video")!;
      expect(badVideo.hasAttribute("src")).toBe(false);
      expect(badVideo.hasAttribute("poster")).toBe(false);
    });

    it("renders AudioPlayer with controls, visible description linked via aria-labelledby, and sanitized URL", () => {
      const { byA2uiId } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["audio_desc", "audio_labeled"],
                },
                {
                  id: "audio_desc",
                  component: "AudioPlayer",
                  url: "https://example.com/ep1.mp3",
                  description: "Episode 1: Solid Signals",
                },
                {
                  id: "audio_labeled",
                  component: "AudioPlayer",
                  url: "javascript:alert(1)",
                  description: "Visible title",
                  "@accessibility": { label: "Explicit Audio Label" },
                },
              ],
            },
          },
        ],
      });

      const audio1Host = byA2uiId("audio_desc")!;
      const audio1 = audio1Host.querySelector("audio")!;
      expect(audio1.controls).toBe(true);
      expect(audio1.getAttribute("src")).toBe("https://example.com/ep1.mp3");
      const labelledById = audio1.getAttribute("aria-labelledby");
      expect(labelledById).toBeTruthy();
      expect(audio1Host.querySelector(`#${CSS.escape(labelledById!)}`)?.textContent).toBe(
        "Episode 1: Solid Signals",
      );

      const audio2 = byA2uiId("audio_labeled")!.querySelector("audio")!;
      expect(audio2.hasAttribute("src")).toBe(false);
      expect(audio2.getAttribute("aria-label")).toBe("Explicit Audio Label");
      expect(audio2.hasAttribute("aria-labelledby")).toBe(false);
    });
  });

  describe("Row, Column, weight, List, Card, Tabs, Modal, and Divider", () => {
    it("applies flexbox justify/align on Row & Column and flex weight on direct children", () => {
      const { byA2uiId, send } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Column",
                  justify: "spaceBetween",
                  align: "center",
                  children: ["top_row"],
                },
                {
                  id: "top_row",
                  component: "Row",
                  justify: "spaceEvenly",
                  align: "end",
                  children: ["left_cell", "right_cell"],
                },
                {
                  id: "left_cell",
                  component: "Text",
                  text: "Left",
                  weight: 1,
                },
                {
                  id: "right_cell",
                  component: "Text",
                  text: "Right",
                  weight: 3,
                },
              ],
            },
          },
        ],
      });

      const colEl = byA2uiId("root")!;
      expect(colEl.style.justifyContent).toBe("space-between");
      expect(colEl.style.alignItems).toBe("center");

      const rowEl = byA2uiId("top_row")!;
      expect(rowEl.style.justifyContent).toBe("space-evenly");
      expect(rowEl.style.alignItems).toBe("flex-end");

      expect(byA2uiId("left_cell")!.style.flex).toContain("1");
      expect(byA2uiId("right_cell")!.style.flex).toContain("3");

      // Removing weight clears style.flex
      send([
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "main",
            components: [{ id: "left_cell", component: "Text", text: "Left" }],
          },
        },
      ]);
      expect(byA2uiId("left_cell")!.style.flex).toBe("");
    });

    it("renders List with role='list'/'listitem', direction/align, and omits unresolved pending children", () => {
      const { byA2uiId, send } = mountA2uiSurface({
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "List",
                  direction: "horizontal",
                  align: "center",
                  children: ["item_ready", "item_pending"],
                },
                {
                  id: "item_ready",
                  component: "Text",
                  text: "Ready Item",
                },
              ],
            },
          },
        ],
      });

      const listHost = byA2uiId("root")!;
      const listEl =
        listHost.getAttribute("role") === "list"
          ? listHost
          : listHost.querySelector<HTMLElement>("[role='list']")!;
      expect(listEl).not.toBeNull();
      expect(listEl.style.alignItems).toBe("center");

      // Pending child must not produce an empty listitem
      expect(listEl.querySelectorAll("[role='listitem']")).toHaveLength(1);

      // Once pending child arrives, second listitem appears
      send([
        {
          version: "1.0",
          updateComponents: {
            surfaceId: "main",
            components: [
              {
                id: "item_pending",
                component: "Text",
                text: "Arrived Item",
              },
            ],
          },
        },
      ]);
      const items = listEl.querySelectorAll("[role='listitem']");
      expect(items).toHaveLength(2);
      expect(items[1]?.textContent).toContain("Arrived Item");
    });

    it("renders Card child and sets role='region' only when an accessible label is provided", () => {
      const { byA2uiId } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Row",
                  children: ["plain_card", "region_card"],
                },
                { id: "plain_card", component: "Card", child: "txt_a" },
                {
                  id: "region_card",
                  component: "Card",
                  child: "txt_b",
                  "@accessibility": { label: "Billing Summary" },
                },
                { id: "txt_a", component: "Text", text: "Plain" },
                { id: "txt_b", component: "Text", text: "Region" },
              ],
            },
          },
        ],
      });

      expect(byA2uiId("plain_card")!.querySelector("[role='region']")).toBeNull();
      expect(byA2uiId("plain_card")!.getAttribute("role")).not.toBe("region");

      const regionHost = byA2uiId("region_card")!;
      const regionEl =
        regionHost.getAttribute("role") === "region"
          ? regionHost
          : regionHost.querySelector("[role='region']");
      expect(regionEl).not.toBeNull();
      expect(regionEl?.getAttribute("aria-label")).toBe("Billing Summary");
    });

    it("renders Tabs with WAI-ARIA tablist/tab/tabpanel semantics, switches tabs, and clamps index when tabs shrink", () => {
      const { byA2uiId, processor } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Tabs",
                  tabs: [
                    { title: "Overview", child: "panel_1" },
                    { title: "Details", child: "panel_2" },
                  ],
                },
                { id: "panel_1", component: "Text", text: "Overview Content" },
                { id: "panel_2", component: "Text", text: "Details Content" },
              ],
            },
          },
        ],
      });

      const tabsHost = byA2uiId("root")!;
      const tablist = tabsHost.querySelector("[role='tablist']")!;
      expect(tablist).not.toBeNull();

      const tabButtons = Array.from(tabsHost.querySelectorAll<HTMLButtonElement>("[role='tab']"));
      expect(tabButtons).toHaveLength(2);
      expect(tabButtons[0]?.getAttribute("aria-selected")).toBe("true");
      expect(tabButtons[1]?.getAttribute("aria-selected")).toBe("false");

      const panel = tabsHost.querySelector("[role='tabpanel']")!;
      expect(panel.textContent).toContain("Overview Content");
      expect(panel.textContent).not.toContain("Details Content");
      expect(panel.getAttribute("aria-labelledby")).toBe(tabButtons[0]?.id);
      expect(tabButtons[0]?.getAttribute("aria-controls")).toBe(panel.id);

      // Switch to second tab
      fireClick(tabButtons[1]!);
      expect(tabButtons[0]?.getAttribute("aria-selected")).toBe("false");
      expect(tabButtons[1]?.getAttribute("aria-selected")).toBe("true");
      expect(panel.textContent).toContain("Details Content");
      expect(panel.getAttribute("aria-labelledby")).toBe(tabButtons[1]?.id);

      // Shrink tabs to 1 entry -> activeIndex (1) is out of bounds and must reset to 0
      processor.processMessages(
        [
          {
            version: "1.0",
            updateComponents: {
              surfaceId: "main",
              components: [
                {
                  id: "root",
                  component: "Tabs",
                  tabs: [{ title: "Overview Only", child: "panel_1" }],
                },
              ],
            },
          },
        ],
        { validationConfig: RELAXED_VALIDATION },
      );
      flush();

      const updatedButtons = Array.from(
        tabsHost.querySelectorAll<HTMLButtonElement>("[role='tab']"),
      );
      expect(updatedButtons).toHaveLength(1);
      expect(updatedButtons[0]?.getAttribute("aria-selected")).toBe("true");
      expect(tabsHost.querySelector("[role='tabpanel']")?.textContent).toContain(
        "Overview Content",
      );
    });

    it("opens Modal on trigger click, ignores clicks inside dialog content, and closes via close button or backdrop", () => {
      const { byA2uiId } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Modal",
                  trigger: "open_trigger",
                  content: "dialog_body",
                  "@accessibility": { label: "Settings Dialog" },
                },
                { id: "open_trigger", component: "Text", text: "Open Settings" },
                { id: "dialog_body", component: "Text", text: "Secret Modal Body" },
              ],
            },
          },
        ],
      });

      const modalHost = byA2uiId("root")!;
      expect(modalHost.querySelector("[role='dialog']")).toBeNull();
      expect(modalHost.textContent).not.toContain("Secret Modal Body");

      // Click trigger -> opens dialog
      fireClick(byA2uiId("open_trigger")!);
      const dialog = modalHost.querySelector<HTMLElement>("[role='dialog']")!;
      expect(dialog).not.toBeNull();
      expect(dialog.getAttribute("aria-modal")).toBe("true");
      expect(dialog.getAttribute("aria-label")).toBe("Settings Dialog");
      expect(dialog.textContent).toContain("Secret Modal Body");

      // Click inside dialog content -> stays open
      fireClick(byA2uiId("dialog_body")!);
      expect(modalHost.querySelector("[role='dialog']")).not.toBeNull();

      // Click close button -> closes dialog
      const closeBtn = dialog.querySelector<HTMLButtonElement>("button[aria-label='Close']")!;
      expect(closeBtn).not.toBeNull();
      fireClick(closeBtn);
      expect(modalHost.querySelector("[role='dialog']")).toBeNull();

      // Re-open and click overlay backdrop -> closes dialog
      fireClick(byA2uiId("open_trigger")!);
      const reopenedDialog = modalHost.querySelector<HTMLElement>("[role='dialog']")!;
      const backdrop = reopenedDialog.parentElement!;
      fireClick(backdrop);
      expect(modalHost.querySelector("[role='dialog']")).toBeNull();
    });

    it("renders Divider as <hr> and sets aria-orientation='vertical' only when axis is vertical", () => {
      const { byA2uiId } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["div_h", "div_v"],
                },
                { id: "div_h", component: "Divider" },
                { id: "div_v", component: "Divider", axis: "vertical" },
              ],
            },
          },
        ],
      });

      const hrH = byA2uiId("div_h")!.querySelector("hr")!;
      expect(hrH).not.toBeNull();
      expect(hrH.hasAttribute("aria-orientation")).toBe(false);

      const hrV = byA2uiId("div_v")!.querySelector("hr")!;
      expect(hrV).not.toBeNull();
      expect(hrV.getAttribute("aria-orientation")).toBe("vertical");
    });
  });
});
