import { effect, getValue, peekValue } from "@a2ui/web_core";
import { type Accessor, createSignal, onCleanup } from "solid-js";

import type { A2uiCoreSignal } from "../types";

export function subscribe<T>(source: A2uiCoreSignal<T>, update: (value: T) => void): void {
  let initial = true;
  const stop = effect(() => {
    const value = getValue(source);
    if (!initial) update(value);
  });
  initial = false;
  onCleanup(stop);
}

export function fromA2uiSignal<T>(signal: A2uiCoreSignal<T>): Accessor<T> {
  const [value, setValue] = createSignal<T>(() => peekValue(signal));
  subscribe(signal, (next) => setValue(() => next));
  return value;
}
