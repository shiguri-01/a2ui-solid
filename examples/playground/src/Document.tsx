import { HydrationScript } from "@solidjs/web";
import type { ParentProps } from "solid-js";

// Document shell discovered by @solidjs/vite-plugin's src/Document.* convention.
export default function Document(props: ParentProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
        <title>a2ui-solid — A2UI Renderer for Solid 2.0</title>
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
