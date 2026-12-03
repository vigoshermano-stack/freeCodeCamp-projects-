import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.warn("Supabase env vars missing - the app will stay in offline-only mode.");
}

export const supabase = url && anonKey ? createClient(url, anonKey) : null;

/**
 * Thin adapter over the tables, shaped for the sync loop.
 * Movement ids are client-generated primary keys, so a retried insert is a
 * conflict the database ignores instead of a duplicate receive.
 */
export function makeClient(db = supabase) {
  if (!db) return null;
  return {
    async pushMovements(rows) {
      const { data, error } = await db
        .from("movements")
        .upsert(rows, { onConflict: "id", ignoreDuplicates: true })
        .select("id");
      if (error) return { data: null, error: { status: error.code, message: error.message } };
      return { data: data && data.length ? data : rows, error: null };
    },
    async pullSince(since) {
      let query = db.from("movements").select("*").order("created_at", { ascending: true }).limit(1000);
      if (since) query = query.gt("created_at", since);
      const { data, error } = await query;
      if (error) return { data: null, error: { status: error.code, message: error.message } };
      return { data, error: null };
    },
    async pullItems() {
      const { data, error } = await db.from("item_docs").select("id, doc, updated_at");
      if (error) return { data: null, error };
      return { data: data.map((row) => ({ ...row.doc, id: row.id })), error: null };
    },
  };
}
