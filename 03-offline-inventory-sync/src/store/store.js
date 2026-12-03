import { configureStore } from "@reduxjs/toolkit";
import inventory, { hydrate, markSynced } from "./inventorySlice.js";
import { flush } from "../sync/supabaseSync.js";
import { load, save } from "./persist.js";

export function createAppStore({ storage, client, nodeId }) {
  const { state: stored } = load(storage);

  const store = configureStore({
    reducer: { inventory },
    preloadedState: { inventory: { ...stored, clock: stored.clock && stored.clock.nodeId ? stored.clock : { nodeId, wall: Date.now(), counter: 0 } } },
    middleware: (getDefault) =>
      getDefault({ serializableCheck: { ignoredActions: ["inventory/acknowledge"] } }),
  });

  // Persist on every change, but never let a full disk break the app.
  let lastWriteFailed = false;
  store.subscribe(() => {
    const result = save(storage, store.getState().inventory);
    if (!result.ok && !lastWriteFailed) {
      lastWriteFailed = true;
      console.warn(result.message);
    }
    if (result.ok) lastWriteFailed = false;
  });

  async function sync() {
    const { outbox } = store.getState().inventory;
    const result = await flush({
      outbox,
      client,
      online: typeof navigator === "undefined" ? true : navigator.onLine,
      onProgress: () => {},
    });
    if (result.sent.length) store.dispatch({ type: "inventory/acknowledge", payload: result.sent });
    if (result.status === "synced") store.dispatch(markSynced());
    return result;
  }

  return { store, sync, hydrate };
}
