import type { ProcessableMessage } from "@a2ui/web_core";

import { DEMO_CATALOG_ID, DEMO_SURFACE_ID } from "./demo-catalog";

export type PresetId = "form" | "repeater" | "streaming";

export interface DemoTask {
  readonly title: string;
  readonly owner: string;
}

export const FORM_MESSAGES: ProcessableMessage[] = [
  {
    version: "1.0",
    createSurface: {
      surfaceId: DEMO_SURFACE_ID,
      catalogId: DEMO_CATALOG_ID,
      dataModel: {
        user: { name: "Ada Lovelace", email: "ada@example.com" },
        seats: 2,
        newsletter: true,
        clicks: 0,
      },
      components: [
        {
          id: "root",
          component: "Column",
          children: ["header_row", "intro", "metrics_row", "form_card", "actions_row"],
        },
        { id: "header_row", component: "Row", children: ["title", "badge"] },
        { id: "title", component: "Text", text: "## A2UI v1.0 × Solid 2.0" },
        {
          id: "badge",
          component: "StatusPill",
          label: "Solid 2.0 + Basic Catalog",
          tone: "ok",
        },
        {
          id: "intro",
          component: "Text",
          text: "Edit the fields below to see **fine-grained two-way data binding**, reactive validation, and custom Solid components rendered inside Universal Web Components.",
        },
        {
          id: "metrics_row",
          component: "Row",
          children: ["metric_guest", "metric_seats", "metric_clicks"],
        },
        {
          id: "metric_guest",
          component: "MetricCard",
          title: "Guest",
          value: { "@path": "/user/name" },
          accent: "#38bdf8",
        },
        {
          id: "metric_seats",
          component: "MetricCard",
          title: "Seats",
          value: { "@call": "formatString", args: { value: "${/seats} guests" } },
          accent: "#a78bfa",
        },
        {
          id: "metric_clicks",
          component: "MetricCard",
          title: "Local Counter",
          value: { "@call": "formatString", args: { value: "${/clicks}" } },
          accent: "#34d399",
        },
        { id: "form_card", component: "Card", child: "form_col" },
        {
          id: "form_col",
          component: "Column",
          children: ["name_field", "email_field", "seats_slider", "newsletter_box"],
        },
        {
          id: "name_field",
          component: "TextField",
          label: "Guest Name",
          placeholder: "Enter guest name",
          value: { "@path": "/user/name" },
        },
        {
          id: "email_field",
          component: "TextField",
          label: "Confirmation Email",
          placeholder: "user@example.com",
          value: { "@path": "/user/email" },
          checks: [
            {
              condition: { "@call": "email", args: { value: { "@path": "/user/email" } } },
              message: "Please enter a valid email address.",
            },
          ],
        },
        {
          id: "seats_slider",
          component: "Slider",
          label: "Party Size",
          value: { "@path": "/seats" },
          min: 1,
          max: 10,
          steps: 9,
        },
        {
          id: "newsletter_box",
          component: "CheckBox",
          label: "Send itinerary updates",
          value: { "@path": "/newsletter" },
        },
        { id: "actions_row", component: "Row", children: ["inc_btn", "submit_btn"] },
        {
          id: "inc_btn",
          component: "Button",
          child: "inc_label",
          action: {
            functionCall: {
              "@call": "incrementCounter",
              args: { path: "/clicks", step: 1 },
            },
          },
        },
        { id: "inc_label", component: "Text", text: "+1 Local Function" },
        {
          id: "submit_btn",
          component: "Button",
          child: "submit_label",
          variant: "primary",
          action: {
            event: {
              name: "submit_reservation",
              context: {
                guest: { "@path": "/user/name" },
                email: { "@path": "/user/email" },
                seats: { "@path": "/seats" },
                newsletter: { "@path": "/newsletter" },
              },
            },
          },
        },
        { id: "submit_label", component: "Text", text: "Dispatch Action Event" },
      ],
    },
  },
];

export const REPEATER_MESSAGES: ProcessableMessage[] = [
  {
    version: "1.0",
    createSurface: {
      surfaceId: DEMO_SURFACE_ID,
      catalogId: DEMO_CATALOG_ID,
      dataModel: {
        tasks: [
          { title: "Parse v1.0 createSurface payload", owner: "web_core" },
          { title: "Bridge signals to Solid 2.0", owner: "a2ui-solid" },
          { title: "Portal custom components cleanly", owner: "HostRegistry" },
        ] satisfies DemoTask[],
      },
      components: [
        { id: "root", component: "Column", children: ["rep_title", "task_list"] },
        { id: "rep_title", component: "Text", text: "## Dynamic List Repeater (`@index`)" },
        {
          id: "task_list",
          component: "List",
          children: { componentId: "task_item", path: "/tasks" },
        },
        {
          id: "task_item",
          component: "MetricCard",
          title: { "@call": "formatString", args: { value: "#${@index()} · ${owner}" } },
          value: { "@path": "title" },
          accent: "#f59e0b",
        },
      ],
    },
  },
];

export const STREAMING_INITIAL_MESSAGES: ProcessableMessage[] = [
  {
    version: "1.0",
    createSurface: {
      surfaceId: DEMO_SURFACE_ID,
      catalogId: DEMO_CATALOG_ID,
      components: [
        { id: "root", component: "Column", children: ["stream_title", "deferred_card"] },
        { id: "stream_title", component: "Text", text: "## Progressive Streaming Demo" },
      ],
    },
  },
];

export const STREAMING_DEFERRED_MESSAGES: ProcessableMessage[] = [
  {
    version: "1.0",
    updateComponents: {
      surfaceId: DEMO_SURFACE_ID,
      components: [
        {
          id: "deferred_card",
          component: "MetricCard",
          title: "Deferred Component",
          value: { "@path": "/status" },
          accent: "#34d399",
        },
      ],
    },
  },
  {
    version: "1.0",
    updateDataModel: {
      surfaceId: DEMO_SURFACE_ID,
      path: "/status",
      value: "Arrived in place without remounting root!",
    },
  },
];
