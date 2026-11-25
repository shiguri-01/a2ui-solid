import { renderMarkdown } from "@a2ui/markdown-it";
import { MessageProcessor, type ProcessableMessage, type SurfaceModel } from "@a2ui/web_core";
import {
  A2uiSurface,
  createA2uiSurfaces,
  MarkdownContext,
  type SolidCatalogComponent,
} from "a2ui-solid";
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";

import "./App.css";
import { createDemoCatalog, DEMO_SURFACE_ID } from "./demo-catalog";
import {
  type DemoTask,
  FORM_MESSAGES,
  type PresetId,
  REPEATER_MESSAGES,
  STREAMING_CHUNKS,
  STREAMING_INITIAL_MESSAGES,
} from "./presets";

const MAX_LOG_ENTRIES = 12;

interface LogEntry {
  readonly id: number;
  readonly kind: "action" | "error" | "stream";
  readonly summary: string;
}

function formatDataModel(surface: SurfaceModel<SolidCatalogComponent> | undefined): string {
  return JSON.stringify(surface?.dataModel.get("/") ?? {}, null, 2);
}

export default function App() {
  const processor = new MessageProcessor<SolidCatalogComponent>([createDemoCatalog()]);
  processor.processMessages(FORM_MESSAGES);

  const surfaces = createA2uiSurfaces(processor);
  const activeSurface = createMemo(() => surfaces()[0]);

  const [preset, setPreset] = createSignal<PresetId>("form");
  const [logs, setLogs] = createSignal<LogEntry[]>([]);
  const [dataSnapshot, setDataSnapshot] = createSignal(
    formatDataModel(processor.model.getSurface(DEMO_SURFACE_ID)),
  );
  let nextLogId = 1;
  let streamTimers: number[] = [];

  const clearStreamTimers = () => {
    for (const id of streamTimers) {
      window.clearTimeout(id);
    }
    streamTimers = [];
  };
  onCleanup(clearStreamTimers);

  const pushLog = (kind: LogEntry["kind"], summary: string) => {
    setLogs((prev) => [{ id: nextLogId++, kind, summary }, ...prev].slice(0, MAX_LOG_ENTRIES));
  };

  createEffect(activeSurface, (surface) => {
    if (!surface) {
      setDataSnapshot("{}");
      return;
    }
    const syncData = () => setDataSnapshot(formatDataModel(surface));
    syncData();

    const actionSub = surface.onAction.subscribe((action) => {
      pushLog("action", `${action.name} ${JSON.stringify(action.context ?? {})}`);
    });
    const errorSub = surface.onError.subscribe((err) => {
      pushLog("error", `${err.code}: ${err.message}`);
    });
    const dataSub = surface.dataModel.subscribe("/", syncData);

    return () => {
      actionSub.unsubscribe();
      errorSub.unsubscribe();
      dataSub.unsubscribe();
    };
  });

  const resetSurface = (
    nextPreset: PresetId,
    messages: ProcessableMessage[],
    logMessage: string,
  ) => {
    clearStreamTimers();
    setPreset(nextPreset);
    if (processor.model.getSurface(DEMO_SURFACE_ID)) {
      processor.processMessages([
        { version: "1.0", deleteSurface: { surfaceId: DEMO_SURFACE_ID } },
      ]);
    }
    processor.processMessages(messages);
    pushLog("stream", logMessage);
  };

  const appendRepeaterTask = () => {
    const surface = processor.model.getSurface(DEMO_SURFACE_ID);
    if (!surface) return;
    const current = (surface.dataModel.get("/tasks") as DemoTask[]) ?? [];
    processor.processMessages([
      {
        version: "1.0",
        updateDataModel: {
          surfaceId: DEMO_SURFACE_ID,
          path: "/tasks",
          value: [...current, { title: `Streamed item #${current.length + 1}`, owner: "agent" }],
        },
      },
    ]);
    pushLog("stream", `Appended item #${current.length + 1} to /tasks`);
  };

  const runStreamingDemo = () => {
    resetSurface(
      "streaming",
      STREAMING_INITIAL_MESSAGES,
      "Chunk 1/4: createSurface with forward references",
    );

    streamTimers = STREAMING_CHUNKS.map((chunk) =>
      window.setTimeout(() => {
        processor.processMessages(chunk.messages);
        pushLog("stream", chunk.log);
      }, chunk.delayMs),
    );
  };

  const presets: Array<{
    readonly id: PresetId;
    readonly label: string;
    readonly onSelect: () => void;
  }> = [
    {
      id: "form",
      label: "Booking & Form",
      onSelect: () => resetSurface("form", FORM_MESSAGES, "Loaded Booking & Form (v1.0) surface"),
    },
    {
      id: "repeater",
      label: "List Repeater",
      onSelect: () =>
        resetSurface(
          "repeater",
          REPEATER_MESSAGES,
          "Loaded Dynamic List Repeater (@index) surface",
        ),
    },
    { id: "streaming", label: "Streaming Upgrade", onSelect: runStreamingDemo },
  ];

  return (
    <main class="workbench">
      <header class="workbench-header">
        <div class="workbench-brand">
          <h1>a2ui-solid</h1>
        </div>
        <div class="tab-bar" role="tablist" aria-label="Demo presets">
          <For each={presets}>
            {(item) => (
              <button
                type="button"
                role="tab"
                aria-selected={preset() === item.id ? "true" : "false"}
                data-testid={`preset-${item.id}`}
                class={["tab-btn", { "tab-btn--active": preset() === item.id }]}
                onClick={item.onSelect}
              >
                {item.label}
              </button>
            )}
          </For>
        </div>
      </header>

      <div class="workbench-grid">
        <section class="surface-pane">
          <MarkdownContext value={renderMarkdown}>
            <For each={surfaces()} fallback={<p class="muted">Waiting for agent surface...</p>}>
              {(surface) => <A2uiSurface surface={surface} />}
            </For>
          </MarkdownContext>
          <Show when={preset() === "repeater"}>
            <div class="host-simulator">
              <div class="host-simulator-meta">
                <span class="host-simulator-label">Host simulator</span>
                <span class="host-simulator-hint">
                  Outside A2UI — pushes <code>updateDataModel</code> to <code>/tasks</code>
                </span>
              </div>
              <button
                type="button"
                data-testid="append-item"
                class="action-btn"
                onClick={appendRepeaterTask}
              >
                + Append item
              </button>
            </div>
          </Show>
          <Show when={preset() === "streaming"}>
            <div class="host-simulator">
              <div class="host-simulator-meta">
                <span class="host-simulator-label">Host simulator</span>
                <span class="host-simulator-hint">Outside A2UI — replays 4 incremental chunks</span>
              </div>
              <button
                type="button"
                data-testid="replay-stream"
                class="action-btn"
                onClick={runStreamingDemo}
              >
                Replay stream
              </button>
            </div>
          </Show>
        </section>

        <aside class="inspector-pane">
          <section class="inspector-card">
            <h2>DataModel Snapshot</h2>
            <pre class="code-block" data-testid="data-snapshot">
              {dataSnapshot()}
            </pre>
          </section>
          <section class="inspector-card">
            <h2>Events &amp; Stream Log</h2>
            <ul class="log-list" data-testid="event-log">
              <For each={logs()} fallback={<li class="muted">No events yet.</li>}>
                {(entry) => (
                  <li class={["log-item", `log-item--${entry.kind}`]}>
                    <span class="log-badge">{entry.kind}</span>
                    <code>{entry.summary}</code>
                  </li>
                )}
              </For>
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
