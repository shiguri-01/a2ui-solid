import { createContext, useContext } from "solid-js";

import type { A2uiNodeContextValue, A2uiSurfaceContextValue, MarkdownRenderer } from "../types";

export const SurfaceContext = createContext<A2uiSurfaceContextValue | null>(null);
export const NodeContext = createContext<A2uiNodeContextValue | null>(null);

export function useA2uiSurface(): A2uiSurfaceContextValue {
  const context = useContext(SurfaceContext);
  if (!context) throw new Error("useA2uiSurface must be used inside A2uiSurface.");
  return context;
}

export function useMarkdownRenderer(): () => MarkdownRenderer | undefined {
  return useContext(SurfaceContext)?.markdownRenderer ?? (() => undefined);
}

export function useA2uiNode(): A2uiNodeContextValue {
  const context = useContext(NodeContext);
  if (!context) throw new Error("useA2uiNode must be used inside A2uiNode.");
  return context;
}
