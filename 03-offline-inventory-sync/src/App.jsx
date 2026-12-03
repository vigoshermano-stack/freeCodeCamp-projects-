import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  addItem,
  postMovement,
  selectLevels,
  selectPendingCount,
  selectRawItems,
  upsertItem,
} from "./store/inventorySlice.js";
import { lowStockReport } from "./domain/inventoryReducer.js";
import { setField } from "./domain/conflict.js";
import { tick } from "./domain/clock.js";

const KINDS = [
  { value: "receive", label: "Received" },
  { value: "issue", label: "Issued" },
  { value: "count", label: "Counted" },
  { value: "damage", label: "Damaged" },
  { value: "adjust", label: "Adjusted" },
];

function Badge({ tone = "muted", children }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export default function App({ sync, nodeId }) {
  const dispatch = useDispatch();
  const levels = useSelector(selectLevels);
  const pending = useSelector(selectPendingCount);
  const clock = useSelector((s) => s.inventory.clock);
  const rawItems = useSelector(selectRawItems);
  const lastSyncedAt = useSelector((s) => s.inventory.lastSyncedAt);

  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ kind: "receive", itemId: "", qty: 1, note: "", actor: "" });
  const [draft, setDraft] = useState({ name: "", sku: "", unit: "ea", location: "", reorderPoint: 2 });

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  // Auto-sync the moment signal returns - nobody wants to remember a button.
  useEffect(() => {
    if (online && pending > 0) {
      void runSync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  async function runSync() {
    if (syncing) return;
    setSyncing(true);
    try {
      const result = await sync();
      setMessage(
        result.status === "synced"
          ? `Synced ${result.sent.length} change(s).`
          : result.status === "offline"
            ? "Still offline - changes are safe on this device."
            : `${result.remaining.length} change(s) waiting. Retry when the signal is better.`,
      );
    } finally {
      setSyncing(false);
    }
  }

  const low = useMemo(() => lowStockReport(levels), [levels]);

  function submitMovement(event) {
    event.preventDefault();
    if (!form.itemId) return setMessage("Pick an item first.");
    if (!form.actor.trim()) return setMessage("Type your name - every change needs an owner.");
    const qty = Number(form.qty);
    const result = dispatch(
      postMovement({
        kind: form.kind,
        itemId: form.itemId,
        qty,
        counted: qty,
        note: form.note,
        actor: form.actor.trim(),
      }),
    );
    setMessage(result.ok ? "Saved on this device." : result.errors.join("; "));
    if (result.ok) setForm((f) => ({ ...f, qty: 1, note: "" }));
  }

  function submitItem(event) {
    event.preventDefault();
    if (!draft.name.trim()) return setMessage("An item needs a name.");
    dispatch(addItem({ ...draft, reorderPoint: Number(draft.reorderPoint) || 0 }));
    setDraft({ name: "", sku: "", unit: "ea", location: "", reorderPoint: 2 });
    setMessage("Item added.");
  }

  function rename(row, field, value) {
    const raw = rawItems.find((item) => item.id === row.id);
    if (!raw) return;
    const next = setField(raw, field, value, tick(clock, Date.now()));
    dispatch(upsertItem(next));
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>Field Inventory</h1>
          <p className="subtle">
            Device <code>{nodeId}</code> - works with no signal, merges when it returns.
          </p>
        </div>
        <div className="topbar__status">
          <Badge tone={online ? "ok" : "warn"}>{online ? "Online" : "Offline"}</Badge>
          <Badge tone={pending ? "warn" : "ok"}>{pending} pending</Badge>
          <button className="btn" onClick={runSync} disabled={syncing || !online}>
            {syncing ? "Syncing..." : "Sync now"}
          </button>
        </div>
      </header>

      {message && <p className="notice">{message}</p>}

      <main className="grid">
        <section className="card">
          <h2>Stock</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th>SKU</th>
                <th>Location</th>
                <th className="num">On hand</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {levels.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty">
                    No items yet - add one on the right, then count it.
                  </td>
                </tr>
              )}
              {levels.map((item) => (
                <tr key={item.id} className={item.reorder ? "row--low" : undefined}>
                  <td>
                    <input
                      className="inline"
                      value={item.name ?? ""}
                      onChange={(e) => rename(item, "name", e.target.value)}
                      aria-label="Item name"
                    />
                  </td>
                  <td>{item.sku || "-"}</td>
                  <td>{item.location || "-"}</td>
                  <td className="num">
                    <strong>{item.onHand}</strong> {item.unit || ""}
                  </td>
                  <td>
                    <button
                      className="btn btn--ghost"
                      onClick={() => setForm((f) => ({ ...f, itemId: item.id, kind: "count" }))}
                    >
                      Count
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card">
          <h2>Record a movement</h2>
          <form onSubmit={submitMovement} className="stack">
            <label>
              Type
              <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </label>
            <label>
              Item
              <select value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })}>
                <option value="">Select...</option>
                {levels.map((i) => (
                  <option key={i.id} value={i.id}>{i.name || i.id}</option>
                ))}
              </select>
            </label>
            <label>
              {form.kind === "count" ? "Counted total" : "Quantity"}
              <input
                type="number"
                min={form.kind === "count" ? 0 : 1}
                value={form.qty}
                onChange={(e) => setForm({ ...form, qty: e.target.value })}
              />
            </label>
            <label>
              Your name
              <input value={form.actor} onChange={(e) => setForm({ ...form, actor: e.target.value })} placeholder="dana" />
            </label>
            <label>
              Note
              <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="why (optional, required above 500)" />
            </label>
            <button className="btn btn--primary" type="submit">Save change</button>
          </form>
        </section>

        <section className="card">
          <h2>New item</h2>
          <form onSubmit={submitItem} className="stack">
            <label>Name<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            <label>SKU<input value={draft.sku} onChange={(e) => setDraft({ ...draft, sku: e.target.value })} /></label>
            <label>Unit<input value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} /></label>
            <label>Location<input value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} /></label>
            <label>
              Reorder at
              <input type="number" min="0" value={draft.reorderPoint} onChange={(e) => setDraft({ ...draft, reorderPoint: e.target.value })} />
            </label>
            <button className="btn" type="submit">Add item</button>
          </form>
        </section>

        <section className="card">
          <h2>Reorder list</h2>
          {low.length === 0 ? (
            <p className="subtle">Nothing below its reorder point.</p>
          ) : (
            <ul className="list">
              {low.map((item) => (
                <li key={item.id}>
                  <span>{item.name || item.id}</span>
                  <Badge tone="warn">{item.onHand} left</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="subtle small">
            Last sync: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : "never"}
          </p>
        </section>
      </main>
    </div>
  );
}
