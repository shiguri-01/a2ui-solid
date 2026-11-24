import type { MarkdownRenderer } from "@a2ui/web_core";
import { type Component, createContext, useContext } from "solid-js";

export const MarkdownContext = createContext<MarkdownRenderer | null>(null);

export function useMarkdownRenderer(): MarkdownRenderer | undefined {
  return useContext(MarkdownContext) ?? undefined;
}

/** What the component in `MarkdownComponentContext` receives. */
export interface MarkdownComponentProps {
  /** The Markdown to render. */
  markdown: string;
}

/**
 * A Solid component that renders the Markdown of web_core's basic catalog `Text`,
 * in place of the function `MarkdownContext` takes, which returns HTML.
 *
 * The component renders inside the app's Solid tree, below the `A2uiSurface` that
 * shows the `Text`, so it reads the app's context. When both contexts are given,
 * this one is used. web_core's `Text` reads one Markdown renderer for the whole
 * page, so give the component to every `A2uiSurface` on the page or to none.
 */
export const MarkdownComponentContext = createContext<Component<MarkdownComponentProps> | null>(
  null,
);
