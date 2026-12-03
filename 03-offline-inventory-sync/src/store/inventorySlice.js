import { createSlice, nanoid } from "@reduxjs/toolkit";
import { createClock, tick } from "../domain/clock.js";
import { mergeCollection, materialize } from "../domain/conflict.js";
import { mergeMovements, movement, stockLevels, validateMovement, onHand } from "../domain/inventoryReducer.js";
import { emptyState } from "./persist.js";

const initialState = emptyState();

const slice = createSlice({
  name: "inventory",
  initialState,
  reducers: {
    hydrate(state, action) {
      return { ...state, ...action.payload };
    },
    setNode(state, action) {
      if (!state.clock.nodeId) state.clock = createClock(action.payload, Date.now());
    },
    tickClock(state, action) {
      state.clock = action.payload;
    },
    recordMovement: {
      reducer(state, action) {
        const mv = action.payload;
        if (state.movements.some((m) => m.id === mv.id)) return;
        state.movements.push(mv);
        state.outbox.push(mv);
      },
      prepare(payload) {
        return { payload };
      },
    },
    upsertItem(state, action) {
      const incoming = action.payload;
      state.items = mergeCollection(state.items, [incoming]);
    },
    mergeRemote(state, action) {
      state.items = mergeCollection(state.items, action.payload.items || []);
      state.movements = mergeMovements(state.movements, action.payload.movements || []);
    },
    acknowledge(state, action) {
      const sent = new Set(action.payload);
      state.outbox = state.outbox.filter((m) => !sent.has(m.id));
      state.lastSyncedAt = Date.now();
    },
    markSynced(state) {
      state.lastSyncedAt = Date.now();
    },
  },
});

export const { hydrate, setNode, recordMovement, upsertItem, mergeRemote, acknowledge, markSynced } = slice.actions;
export default slice.reducer;

// ---- selectors ----------------------------------------------------------

export const selectRows = (state) =>
  materialize(state.inventory.items).map((row) => ({
    ...row,
    onHand: onHand(state.inventory.movements, row.id),
  }));

export const selectLevels = (state) =>
  stockLevels(state.inventory.movements, materialize(state.inventory.items));

export const selectPendingCount = (state) => state.inventory.outbox.length;

/** Raw stamped documents - edits must start from these, not from flattened rows. */
export const selectRawItems = (state) => state.inventory.items;

// ---- thunks -------------------------------------------------------------

/**
 * Build, validate and commit a movement in one step so the UI cannot record a
 * change that the rules would reject.
 */
export function postMovement({ kind, itemId, qty, note = "", actor, counted }) {
  return (dispatch, getState) => {
    const state = getState().inventory;
    const current = onHand(state.movements, itemId);
    const clock = tick(state.clock, Date.now());
    dispatch({ type: "inventory/tickClock", payload: clock });

    const delta = kind === "count" ? counted - current : qty;
    if (delta === 0) return { ok: false, errors: ["nothing to change"] };

    const mv = movement({ kind, itemId, qty: delta, note, actor, clock });
    const check = validateMovement(mv, current);
    if (!check.ok) return check;

    dispatch(recordMovement(mv));
    return { ok: true, movement: mv };
  };
}

export function addItem({ name, sku, unit = "ea", location = "", unitPrice = 0, reorderPoint = 0 }) {
  return (dispatch, getState) => {
    const clock = tick(getState().inventory.clock, Date.now());
    const item = { id: nanoid(10), fields: {}, deleted: null };
    const withFields = { ...item, fields: {} };
    for (const [field, value] of Object.entries({ name, sku, unit, location, unitPrice, reorderPoint })) {
      withFields.fields[field] = { value, clock };
    }
    dispatch(upsertItem(withFields));
    return withFields;
  };
}
