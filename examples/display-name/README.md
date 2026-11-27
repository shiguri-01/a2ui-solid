# Display name

This example shows how an A2UI v1.0 message defines a form, how user input goes back to the agent as an action, and how the reply updates the UI. The agent runs locally in the browser.

From the repository root:

```sh
vp install
vp run a2ui-solid#build
vp run display-name#dev
```

1. On page load, compare the form with `updateComponents` in **A2UI messages**. The text field writes to `/draftName`. You can also inspect `createSurface` and the initial `updateDataModel`.
2. Edit the name. The current display name stays at its saved value while you type. Clearing the field disables **Save**.
3. Select **Save**. The inspector switches to **Submission** and shows the `saveDisplayName` action and the agent's `updateDataModel` reply. The reply writes to `/currentName`, updating the current display name.

- [`src/display-name.ts`](src/display-name.ts) defines the A2UI messages and the local agent's reply.
- [`src/App.tsx`](src/App.tsx) connects `MessageProcessor` to `A2uiSurface` and displays the exchanged messages.
