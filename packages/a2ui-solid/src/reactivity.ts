import {
  effect as a2uiEffect,
  getValue,
  isSignal,
  peekValue,
  type Signal as A2uiSignal,
} from "@a2ui/web_core";
import {
  type Accessor,
  createEffect,
  createSignal,
  getOwner,
  onCleanup,
  runWithOwner,
  untrack,
} from "solid-js";

interface SignalBox<T> {
  readonly current: T;
}

function createBoxedSignal<T>(initial: T) {
  return createSignal<SignalBox<T>>(
    { current: initial },
    {
      ownedWrite: true,
      equals: (prev, next) => Object.is(prev.current, next.current),
    },
  );
}

function subscribeA2uiSignal<T>(
  a2uiSignal: A2uiSignal<T>,
  onUpdate: (next: T) => void,
): () => void {
  let initialized = false;
  return a2uiEffect(() => {
    const next = getValue(a2uiSignal);
    if (!initialized) {
      initialized = true;
      return;
    }
    onUpdate(next);
  });
}

/**
 * Bridges an `@a2ui/web_core` signal — or a reactive accessor returning one —
 * into a Solid 2.0 `Accessor<T>`. Values are boxed so function-typed `T` values
 * are never misread as Solid 2.0 derived-signal compute functions.
 */
export function createSignalValue<T>(source: A2uiSignal<T> | Accessor<A2uiSignal<T>>): Accessor<T> {
  if (typeof source === "function" && !isSignal(source)) {
    const [box, setBox] = createBoxedSignal(peekValue(untrack(source)));

    createEffect(source, (currentSignal) => {
      setBox({ current: peekValue(currentSignal) });
      return subscribeA2uiSignal(currentSignal, (next) => setBox({ current: next }));
    });

    return () => box().current;
  }

  const a2uiSignal = source as A2uiSignal<T>;
  const [box, setBox] = createBoxedSignal(peekValue(a2uiSignal));
  onCleanup(subscribeA2uiSignal(a2uiSignal, (next) => setBox({ current: next })));
  return () => box().current;
}

/**
 * Lazily instantiates a reactive accessor under the capturing owner on first
 * read, so components that never read a field (such as `metadata`) pay zero
 * subscription overhead.
 */
export function createLazyAccessor<T>(factory: () => Accessor<T>): Accessor<T> {
  const owner = getOwner();
  let inner: Accessor<T> | undefined;
  return () => {
    if (!inner) {
      inner = owner ? runWithOwner(owner, factory)! : factory();
    }
    return inner();
  };
}
