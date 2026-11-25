import type { MarkdownRenderer } from "@a2ui/web_core";
import { type Component, createContext, useContext } from "solid-js";

/**
 * Provides an HTML-returning Markdown renderer scoped to descendant
 * `<A2uiSurface>` trees (delivered to Basic Catalog `Text` via Lit context
 * without mutating the page-global renderer).
 */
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
 * shows the `Text`, so it reads the app's context. Both contexts are scoped to
 * their descendant `<A2uiSurface>` subtrees via Lit context; when both contexts
 * are given, `MarkdownComponentContext` takes precedence.
 */
export const MarkdownComponentContext = createContext<Component<MarkdownComponentProps> | null>(
  null,
);
