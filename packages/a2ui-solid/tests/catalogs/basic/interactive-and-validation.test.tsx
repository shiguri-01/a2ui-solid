import { STRICT_VALIDATION } from "@a2ui/web_core";
import { describe, expect, it } from "vite-plus/test";

import { BASIC_CATALOG_ID } from "../../../src";
import {
  fireChange,
  fireCheckboxChange,
  fireClick,
  fireInput,
  mountA2uiSurface,
} from "../../helpers";

describe("A2UI v1.0 Basic Catalog — interactive and Checkable form components", () => {
  describe("Button", () => {
    it("renders variants, triggers action when valid, and disables when @checks fails", () => {
      const triggered: string[] = [];

      const { byA2uiId, send } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        actionHandler: (a) => {
          triggered.push(a.name);
        },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: { ready: false },
              components: [
                {
                  id: "root",
                  component: "Row",
                  children: ["primary_btn", "borderless_btn"],
                },
                {
                  id: "primary_btn",
                  component: "Button",
                  variant: "primary",
                  child: "p_txt",
                  "@checks": [
                    {
                      condition: { "@path": "/ready" },
                      message: "Must be ready",
                    },
                  ],
                  action: { event: { name: "submitPrimary" } },
                },
                {
                  id: "borderless_btn",
                  component: "Button",
                  variant: "borderless",
                  child: "b_txt",
                  action: { event: { name: "clickBorderless" } },
                },
                { id: "p_txt", component: "Text", text: "Submit" },
                { id: "b_txt", component: "Text", text: "Learn more" },
              ],
            },
          },
        ],
      });

      const primaryBtn = byA2uiId("primary_btn")!.querySelector("button")!;
      const borderlessBtn = byA2uiId("borderless_btn")!.querySelector("button")!;

      expect(primaryBtn.type).toBe("button");
      expect(primaryBtn.disabled).toBe(true);
      fireClick(primaryBtn);
      expect(triggered).toEqual([]);

      fireClick(borderlessBtn);
      expect(triggered).toEqual(["clickBorderless"]);

      // Flip /ready to true -> primary button enables and dispatches action
      send([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/ready",
            value: true,
          },
        },
      ]);
      expect(primaryBtn.disabled).toBe(false);
      fireClick(primaryBtn);
      expect(triggered).toEqual(["clickBorderless", "submitPrimary"]);
    });
  });

  describe("TextField", () => {
    it("renders shortText, number, obscured, and longText variants with linked <label>, placeholder, two-way binding, and validation ARIA", () => {
      const { byA2uiId, processor } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: {
                username: "",
                age: "25",
                secret: "pw",
                bio: "Hello\nWorld",
              },
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["tf_short", "tf_num", "tf_obscured", "tf_long"],
                },
                {
                  id: "tf_short",
                  component: "TextField",
                  label: "Username",
                  placeholder: "Enter handle",
                  value: { "@path": "/username" },
                  "@checks": [
                    {
                      condition: {
                        "@call": "required",
                        args: { value: { "@path": "/username" } },
                      },
                      message: "Username cannot be blank",
                    },
                  ],
                },
                {
                  id: "tf_num",
                  component: "TextField",
                  label: "Age",
                  variant: "number",
                  value: { "@path": "/age" },
                },
                {
                  id: "tf_obscured",
                  component: "TextField",
                  label: "Secret",
                  variant: "obscured",
                  value: { "@path": "/secret" },
                },
                {
                  id: "tf_long",
                  component: "TextField",
                  label: "Biography",
                  variant: "longText",
                  placeholder: "Tell us about yourself",
                  value: { "@path": "/bio" },
                },
              ],
            },
          },
        ],
      });

      const shortHost = byA2uiId("tf_short")!;
      const shortInput = shortHost.querySelector("input")!;
      const shortLabel = shortHost.querySelector("label")!;
      expect(shortInput.type).toBe("text");
      expect(shortInput.placeholder).toBe("Enter handle");
      expect(shortLabel.getAttribute("for")).toBe(shortInput.id);
      expect(shortInput.getAttribute("aria-invalid")).toBe("true");
      const errId = shortInput.getAttribute("aria-describedby")!;
      expect(errId).toBeTruthy();
      expect(shortHost.querySelector(`#${CSS.escape(errId)}`)?.textContent).toContain(
        "Username cannot be blank",
      );

      fireInput(shortInput, "shiguri");
      expect(processor.getSurface("main")?.dataModel.get("/username")).toBe("shiguri");
      expect(shortInput.hasAttribute("aria-invalid")).toBe(false);
      expect(shortInput.hasAttribute("aria-describedby")).toBe(false);

      expect(byA2uiId("tf_num")!.querySelector("input")!.type).toBe("number");
      expect(byA2uiId("tf_obscured")!.querySelector("input")!.type).toBe("password");

      const bioTextarea = byA2uiId("tf_long")!.querySelector("textarea")!;
      expect(bioTextarea).not.toBeNull();
      expect(bioTextarea.placeholder).toBe("Tell us about yourself");
      expect(bioTextarea.value).toBe("Hello\nWorld");
      fireInput(bioTextarea, "Updated bio");
      expect(processor.getSurface("main")?.dataModel.get("/bio")).toBe("Updated bio");
    });
  });

  describe("CheckBox", () => {
    it("binds boolean state two-way and displays @checks validation errors", () => {
      const { byA2uiId, processor, send } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: { accepted: false },
              components: [
                {
                  id: "root",
                  component: "CheckBox",
                  label: "I accept the terms",
                  value: { "@path": "/accepted" },
                  "@checks": [
                    {
                      condition: { "@path": "/accepted" },
                      message: "You must accept the terms",
                    },
                  ],
                },
              ],
            },
          },
        ],
      });

      const host = byA2uiId("root")!;
      const checkbox = host.querySelector<HTMLInputElement>("input[type='checkbox']")!;
      expect(checkbox.checked).toBe(false);
      expect(checkbox.getAttribute("aria-invalid")).toBe("true");
      expect(host.textContent).toContain("You must accept the terms");

      fireCheckboxChange(checkbox, true);
      expect(processor.getSurface("main")?.dataModel.get("/accepted")).toBe(true);
      expect(checkbox.checked).toBe(true);
      expect(checkbox.hasAttribute("aria-invalid")).toBe(false);
      expect(host.textContent).not.toContain("You must accept the terms");

      // External dataModel update reflects back onto checkbox.checked
      send([
        {
          version: "1.0",
          updateDataModel: {
            surfaceId: "main",
            path: "/accepted",
            value: false,
          },
        },
      ]);
      expect(checkbox.checked).toBe(false);
      expect(checkbox.getAttribute("aria-invalid")).toBe("true");
    });
  });

  describe("ChoicePicker", () => {
    it("supports mutuallyExclusive radio group, multipleSelection checkboxes, chips displayStyle, filtering, and warning vs error @checks", () => {
      const { byA2uiId, processor } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: {
                singleChoice: ["ts"],
                multiChoice: ["solid"],
                chipChoice: [],
                softWarning: {
                  valid: false,
                  message: "Consider selecting at least two",
                  severity: "warning",
                  code: "SOFT_WARN",
                },
              },
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["cp_single", "cp_multi", "cp_chips"],
                },
                {
                  id: "cp_single",
                  component: "ChoicePicker",
                  label: "Language",
                  variant: "mutuallyExclusive",
                  options: [
                    { label: "TypeScript", value: "ts" },
                    { label: "Rust", value: "rs" },
                  ],
                  value: { "@path": "/singleChoice" },
                },
                {
                  id: "cp_multi",
                  component: "ChoicePicker",
                  label: "Frameworks",
                  variant: "multipleSelection",
                  filterable: true,
                  options: [
                    { label: "SolidJS", value: "solid" },
                    { label: "Svelte", value: "svelte" },
                    { label: "Vue", value: "vue" },
                  ],
                  value: { "@path": "/multiChoice" },
                  "@checks": [{ condition: { "@path": "/softWarning" } }],
                },
                {
                  id: "cp_chips",
                  component: "ChoicePicker",
                  label: "Topics",
                  variant: "multipleSelection",
                  displayStyle: "chips",
                  options: [
                    { label: "A2UI", value: "a2ui" },
                    { label: "MCP", value: "mcp" },
                  ],
                  value: { "@path": "/chipChoice" },
                  "@checks": [
                    {
                      condition: {
                        "@call": "required",
                        args: { value: { "@path": "/chipChoice" } },
                      },
                      message: "Select at least one topic",
                    },
                  ],
                },
              ],
            },
          },
        ],
      });

      // 1. Mutually exclusive radio group
      const singleHost = byA2uiId("cp_single")!;
      const radioGroup = singleHost.querySelector("[role='radiogroup']")!;
      expect(radioGroup).not.toBeNull();
      const radios = Array.from(
        singleHost.querySelectorAll<HTMLInputElement>("input[type='radio']"),
      );
      expect(radios).toHaveLength(2);
      expect(radios[0]?.checked).toBe(true);
      expect(radios[1]?.checked).toBe(false);
      expect(radios[0]?.name).toBeTruthy();
      expect(radios[0]?.name).toBe(radios[1]?.name);

      fireCheckboxChange(radios[1]!, true);
      expect(processor.getSurface("main")?.dataModel.get("/singleChoice")).toEqual(["rs"]);

      // 2. Multiple selection + filterable + warning check (severity: 'warning' keeps isValid === true!)
      const multiHost = byA2uiId("cp_multi")!;
      const multiGroup = multiHost.querySelector("[role='group']")!;
      expect(multiGroup.hasAttribute("aria-invalid")).toBe(false);

      const filterInput = multiHost.querySelector<HTMLInputElement>(
        "input[aria-label='Filter options']",
      )!;
      expect(filterInput).not.toBeNull();
      fireInput(filterInput, "sve");
      const filteredCheckboxes = Array.from(
        multiHost.querySelectorAll<HTMLInputElement>("input[type='checkbox']"),
      );
      expect(filteredCheckboxes).toHaveLength(1);
      expect(filteredCheckboxes[0]?.value).toBe("svelte");

      // Selecting filtered item appends to existing selection ["solid"] -> ["solid", "svelte"]
      fireCheckboxChange(filteredCheckboxes[0]!, true);
      expect(processor.getSurface("main")?.dataModel.get("/multiChoice")).toEqual([
        "solid",
        "svelte",
      ]);

      // 3. Chips displayStyle + required error check
      const chipsHost = byA2uiId("cp_chips")!;
      const chipsGroup = chipsHost.querySelector("[role='group']")!;
      expect(chipsGroup.getAttribute("aria-invalid")).toBe("true");
      expect(chipsHost.textContent).toContain("Select at least one topic");

      const chipButtons = Array.from(
        chipsHost.querySelectorAll<HTMLButtonElement>("button[aria-pressed]"),
      );
      expect(chipButtons).toHaveLength(2);
      expect(chipButtons[0]?.getAttribute("aria-pressed")).toBe("false");

      fireClick(chipButtons[0]!);
      expect(processor.getSurface("main")?.dataModel.get("/chipChoice")).toEqual(["a2ui"]);
      expect(chipButtons[0]?.getAttribute("aria-pressed")).toBe("true");
      expect(chipsGroup.hasAttribute("aria-invalid")).toBe(false);

      // Clicking selected chip again deselects it in multipleSelection mode
      fireClick(chipButtons[0]!);
      expect(processor.getSurface("main")?.dataModel.get("/chipChoice")).toEqual([]);
      expect(chipButtons[0]?.getAttribute("aria-pressed")).toBe("false");
    });
  });

  describe("Slider", () => {
    it("computes step from steps, omits step when max <= min, writes numbers on input, and validates @checks", () => {
      const { byA2uiId, processor } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: { volume: 10 },
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["slider_stepped", "slider_degenerate"],
                },
                {
                  id: "slider_stepped",
                  component: "Slider",
                  label: "Volume",
                  min: 0,
                  max: 100,
                  steps: 5,
                  value: { "@path": "/volume" },
                  "@checks": [
                    {
                      condition: {
                        "@call": "numeric",
                        args: { value: { "@path": "/volume" }, min: 20 },
                      },
                      message: "Volume must be at least 20",
                    },
                  ],
                },
                {
                  id: "slider_degenerate",
                  component: "Slider",
                  min: 50,
                  max: 50,
                  steps: 5,
                  value: 50,
                },
              ],
            },
          },
        ],
      });

      const steppedHost = byA2uiId("slider_stepped")!;
      const rangeInput = steppedHost.querySelector<HTMLInputElement>("input[type='range']")!;
      expect(rangeInput.min).toBe("0");
      expect(rangeInput.max).toBe("100");
      expect(rangeInput.step).toBe("20");
      expect(rangeInput.getAttribute("aria-invalid")).toBe("true");
      expect(steppedHost.textContent).toContain("Volume must be at least 20");

      fireInput(rangeInput, "60");
      // Must write a number (60), not a string ("60"), into DataModel!
      expect(processor.getSurface("main")?.dataModel.get("/volume")).toBe(60);
      expect(rangeInput.hasAttribute("aria-invalid")).toBe(false);

      const degenerateRange =
        byA2uiId("slider_degenerate")!.querySelector<HTMLInputElement>("input[type='range']")!;
      expect(degenerateRange.hasAttribute("step")).toBe(false);
    });
  });

  describe("DateTimeInput", () => {
    it("normalizes ISO 8601 values (stripping Z/seconds for HTML5 inputs) across date-only, time-only, and combined modes", () => {
      const { byA2uiId, processor } = mountA2uiSurface({
        processorOptions: { validationConfig: STRICT_VALIDATION },
        messages: [
          {
            version: "1.0",
            createSurface: {
              surfaceId: "main",
              catalogId: BASIC_CATALOG_ID,
              dataModel: {
                defaultDate: "2026-11-27T09:30:00Z",
                onlyTime: "14:45:00",
                combined: "2026-11-27T08:15:00",
              },
              components: [
                {
                  id: "root",
                  component: "Column",
                  children: ["dt_default", "dt_time", "dt_both"],
                },
                {
                  id: "dt_default",
                  component: "DateTimeInput",
                  label: "Departure Date",
                  value: { "@path": "/defaultDate" },
                  min: "2026-01-01",
                  max: "2026-12-31",
                },
                {
                  id: "dt_time",
                  component: "DateTimeInput",
                  label: "Alarm",
                  enableTime: true,
                  value: { "@path": "/onlyTime" },
                },
                {
                  id: "dt_both",
                  component: "DateTimeInput",
                  label: "Meeting",
                  enableDate: true,
                  enableTime: true,
                  value: { "@path": "/combined" },
                  min: "2026-11-27T07:00:00",
                  max: "2026-12-25T20:00:00",
                  "@checks": [
                    {
                      condition: {
                        "@call": "required",
                        args: { value: { "@path": "/combined" } },
                      },
                    },
                  ],
                },
              ],
            },
          },
        ],
      });

      // 1. Default (enableDate & enableTime omitted) -> date input
      const defaultHost = byA2uiId("dt_default")!;
      const dateOnlyInput = defaultHost.querySelector<HTMLInputElement>("input[type='date']")!;
      expect(dateOnlyInput).not.toBeNull();
      expect(defaultHost.querySelector("input[type='time']")).toBeNull();
      expect(dateOnlyInput.value).toBe("2026-11-27");
      expect(dateOnlyInput.min).toBe("2026-01-01");
      expect(dateOnlyInput.max).toBe("2026-12-31");

      fireChange(dateOnlyInput, "2026-12-01");
      expect(processor.getSurface("main")?.dataModel.get("/defaultDate")).toBe("2026-12-01");

      // 2. Time-only (enableTime: true, enableDate omitted) -> time input
      const timeHost = byA2uiId("dt_time")!;
      expect(timeHost.querySelector("input[type='date']")).toBeNull();
      const timeOnlyInput = timeHost.querySelector<HTMLInputElement>("input[type='time']")!;
      expect(timeOnlyInput.value).toBe("14:45");

      fireChange(timeOnlyInput, "16:20");
      expect(processor.getSurface("main")?.dataModel.get("/onlyTime")).toBe("16:20");

      // 3. Combined (enableDate: true, enableTime: true) -> group with both date and time inputs
      const bothHost = byA2uiId("dt_both")!;
      expect(bothHost.querySelector("[role='group']")).not.toBeNull();
      const bothDate = bothHost.querySelector<HTMLInputElement>("input[type='date']")!;
      const bothTime = bothHost.querySelector<HTMLInputElement>("input[type='time']")!;
      expect(bothDate.value).toBe("2026-11-27");
      expect(bothTime.value).toBe("08:15");
      expect(bothTime.min).toBe("07:00");
      expect(bothTime.max).toBe("");

      fireChange(bothDate, "2026-12-25");
      expect(processor.getSurface("main")?.dataModel.get("/combined")).toBe("2026-12-25T08:15:00");
      expect(bothTime.min).toBe("");
      expect(bothTime.max).toBe("20:00");

      fireChange(bothTime, "19:45");
      expect(processor.getSurface("main")?.dataModel.get("/combined")).toBe("2026-12-25T19:45:00");
    });
  });
});
