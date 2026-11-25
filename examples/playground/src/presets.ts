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
          children: ["title", "intro", "metrics_row", "form_card", "actions_row"],
        },
        { id: "title", component: "Text", text: "## Reservation Form" },
        {
          id: "intro",
          component: "Text",
          text: "Edit the fields below to test two-way data binding, validation, and custom Solid components.",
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
        },
        {
          id: "metric_seats",
          component: "MetricCard",
          title: "Seats",
          value: { "@call": "formatString", args: { value: "${/seats} guests" } },
        },
        {
          id: "metric_clicks",
          component: "MetricCard",
          title: "Local Counter",
          value: { "@call": "formatString", args: { value: "${/clicks}" } },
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
      dataModel: {
        chunks: 1,
        totalChunks: 4,
      },
      components: [
        {
          id: "root",
          component: "Column",
          children: [
            "stream_header",
            "stream_summary",
            "stream_metrics",
            "deferred_card",
            "stream_details",
            "stream_action",
          ],
        },
        {
          id: "stream_header",
          component: "Row",
          children: ["stream_title", "stream_status"],
        },
        { id: "stream_title", component: "Text", text: "## Progressive Streaming Demo" },
        { id: "stream_status", component: "StatusPill", label: "Streaming 1/4...", tone: "warn" },
      ],
    },
  },
];

export const STREAMING_CHUNKS: ReadonlyArray<{
  readonly delayMs: number;
  readonly log: string;
  readonly messages: ProcessableMessage[];
}> = [
  {
    delayMs: 350,
    log: "Chunk 2/4: summary text arrived",
    messages: [
      {
        version: "1.0",
        updateComponents: {
          surfaceId: DEMO_SURFACE_ID,
          components: [
            {
              id: "stream_status",
              component: "StatusPill",
              label: "Streaming 2/4...",
              tone: "warn",
            },
            {
              id: "stream_summary",
              component: "Text",
              text: "Components referenced by `root` arrive incrementally and mount in place without remounting existing nodes.",
            },
          ],
        },
      },
      {
        version: "1.0",
        updateDataModel: {
          surfaceId: DEMO_SURFACE_ID,
          path: "/chunks",
          value: 2,
        },
      },
    ],
  },
  {
    delayMs: 700,
    log: "Chunk 3/4: metrics row arrived",
    messages: [
      {
        version: "1.0",
        updateComponents: {
          surfaceId: DEMO_SURFACE_ID,
          components: [
            {
              id: "stream_status",
              component: "StatusPill",
              label: "Streaming 3/4...",
              tone: "warn",
            },
            {
              id: "stream_metrics",
              component: "Row",
              children: ["stream_m_chunks", "stream_m_latency", "stream_m_mounts"],
            },
            {
              id: "stream_m_chunks",
              component: "MetricCard",
              title: "Chunks Received",
              value: { "@call": "formatString", args: { value: "${/chunks} / ${/totalChunks}" } },
            },
            {
              id: "stream_m_latency",
              component: "MetricCard",
              title: "Simulated Interval",
              value: "350 ms",
            },
            {
              id: "stream_m_mounts",
              component: "MetricCard",
              title: "Root Mounts",
              value: "1 (preserved)",
            },
          ],
        },
      },
      {
        version: "1.0",
        updateDataModel: {
          surfaceId: DEMO_SURFACE_ID,
          path: "/chunks",
          value: 3,
        },
      },
    ],
  },
  {
    delayMs: 1050,
    log: "Chunk 4/4: deferred card, details & action arrived",
    messages: [
      {
        version: "1.0",
        updateComponents: {
          surfaceId: DEMO_SURFACE_ID,
          components: [
            { id: "stream_status", component: "StatusPill", label: "Complete", tone: "ok" },
            {
              id: "deferred_card",
              component: "MetricCard",
              title: "Deferred Component",
              value: { "@path": "/status" },
            },
            { id: "stream_details", component: "Card", child: "stream_details_col" },
            {
              id: "stream_details_col",
              component: "Column",
              children: ["stream_details_heading", "stream_details_body"],
            },
            { id: "stream_details_heading", component: "Text", text: "### Stream Summary" },
            {
              id: "stream_details_body",
              component: "Text",
              text: "- Forward references in `root.children` resolved as each chunk landed\n- `StatusPill` updated reactively from `warn` to `ok`\n- Existing DOM nodes stayed mounted throughout",
            },
            {
              id: "stream_action",
              component: "Button",
              child: "stream_action_label",
              variant: "primary",
              action: {
                event: {
                  name: "acknowledge_stream",
                  context: {
                    chunks: { "@path": "/chunks" },
                    status: { "@path": "/status" },
                  },
                },
              },
            },
            { id: "stream_action_label", component: "Text", text: "Acknowledge Stream" },
          ],
        },
      },
      {
        version: "1.0",
        updateDataModel: {
          surfaceId: DEMO_SURFACE_ID,
          path: "/chunks",
          value: 4,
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
    ],
  },
];
