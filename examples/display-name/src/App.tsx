import { MessageProcessor, type OutboundActionMessage, STRICT_VALIDATION } from "@a2ui/web_core";
import { A2uiSurface, basicCatalog } from "a2ui-solid";
import { createSignal, For, onCleanup, Show } from "solid-js";

import { initialMessages, respondToSave, surfaceId } from "./display-name";

import "./App.css";

const messageTabs = [
  { id: "initial", label: "Initial rendering" },
  { id: "submission", label: "Submission" },
] as const;

type MessageView = (typeof messageTabs)[number]["id"];
type InitialMessageName = keyof typeof initialMessages;

const initialMessageNames = Object.keys(initialMessages);

function isInitialMessageName(name: string): name is InitialMessageName {
  return Object.hasOwn(initialMessages, name);
}

export default function App() {
  const [view, setView] = createSignal<MessageView>("initial");
  const [initialMessage, setInitialMessage] = createSignal<InitialMessageName>("updateComponents");
  const [exchange, setExchange] = createSignal<{
    action: OutboundActionMessage;
    reply: NonNullable<ReturnType<typeof respondToSave>>;
  }>();

  const processor = new MessageProcessor([basicCatalog], undefined, {
    version: "1.0",
    validationConfig: STRICT_VALIDATION,
    unifiedOutbound: true,
    outboundListener(message) {
      if (!("action" in message)) return;

      const reply = respondToSave(message);
      if (!reply) return;

      processor.processMessages(reply);
      setExchange({ action: message, reply });
      setView("submission");
    },
  });
  onCleanup(() => processor.dispose());

  processor.processMessages(Object.values(initialMessages));
  const surface = processor.getSurface(surfaceId);

  function handleTabKey(event: KeyboardEvent & { currentTarget: HTMLDivElement }) {
    let next: MessageView;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        next = view() === "initial" ? "submission" : "initial";
        break;
      case "Home":
        next = "initial";
        break;
      case "End":
        next = "submission";
        break;
      default:
        return;
    }

    event.preventDefault();
    setView(next);
    event.currentTarget.querySelector<HTMLButtonElement>("#tab-" + next)?.focus();
  }

  return (
    <main>
      <section class="editor" aria-labelledby="editor-heading">
        <h1 id="editor-heading">Change your display name</h1>
        <A2uiSurface surface={surface} fallback={<p>Loading the form…</p>} />
      </section>

      <aside class="inspector" aria-labelledby="messages-heading">
        <h2 id="messages-heading">A2UI messages</h2>
        <div
          class="message-views"
          role="tablist"
          aria-label="Message stage"
          onKeyDown={handleTabKey}
        >
          <For each={messageTabs}>
            {(tab) => (
              <button
                type="button"
                role="tab"
                id={"tab-" + tab.id}
                aria-controls={"panel-" + tab.id}
                aria-selected={view() === tab.id ? "true" : "false"}
                tabindex={view() === tab.id ? 0 : -1}
                onClick={() => setView(tab.id)}
              >
                {tab.label}
              </button>
            )}
          </For>
        </div>

        <div
          id="panel-initial"
          role="tabpanel"
          aria-labelledby="tab-initial"
          hidden={view() !== "initial"}
        >
          <label class="message-picker">
            <span>Agent → Renderer</span>
            <span class="select-control">
              <select
                value={initialMessage()}
                onChange={(event) => {
                  const name = event.currentTarget.value;
                  if (isInitialMessageName(name)) setInitialMessage(name);
                }}
              >
                <For each={initialMessageNames}>
                  {(name) => <option value={name}>{name}</option>}
                </For>
              </select>
            </span>
          </label>
          <Show when={initialMessages[initialMessage()]} keyed>
            {(message) => (
              <pre aria-label={initialMessage() + " message"} tabindex={0}>
                {JSON.stringify(message, null, 2)}
              </pre>
            )}
          </Show>
        </div>

        <div
          id="panel-submission"
          role="tabpanel"
          aria-labelledby="tab-submission"
          tabindex={exchange() ? undefined : 0}
          hidden={view() !== "submission"}
        >
          <Show when={exchange()} keyed fallback={<p>Save a name to see the action and reply.</p>}>
            {(sent) => (
              <>
                <h3 id="action-heading">Renderer → Agent</h3>
                <pre aria-labelledby="action-heading" tabindex={0}>
                  {JSON.stringify(sent.action, null, 2)}
                </pre>
                <h3 id="reply-heading">Agent → Renderer</h3>
                <pre aria-labelledby="reply-heading" tabindex={0}>
                  {JSON.stringify(sent.reply, null, 2)}
                </pre>
              </>
            )}
          </Show>
        </div>
      </aside>
    </main>
  );
}
