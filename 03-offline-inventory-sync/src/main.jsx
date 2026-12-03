import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import App from "./App.jsx";
import { createAppStore } from "./store/store.js";
import { makeClient } from "./sync/supabaseClient.js";
import { memoryStorage } from "./store/persist.js";
import "./styles.css";

const nodeId = localStorage.getItem("inventory.nodeId") || `node-${Math.random().toString(36).slice(2, 8)}`;
localStorage.setItem("inventory.nodeId", nodeId);

// Safari private mode throws on localStorage access; fall back without losing the session.
let storage = localStorage;
try {
  localStorage.setItem("inventory.probe", "1");
  localStorage.removeItem("inventory.probe");
} catch {
  storage = memoryStorage();
}

const { store, sync } = createAppStore({ storage, client: makeClient(), nodeId });

createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <App sync={sync} nodeId={nodeId} />
  </Provider>,
);
