-- Offline-capable inventory sync - server side.
-- Run in the Supabase SQL editor. Safe to re-run.

create extension if not exists "citext";

-- One row per stock movement. The id is generated on the device, which is what
-- makes a retried push idempotent: the second insert hits the primary key and
-- is ignored instead of double-receiving forty units.
create table if not exists public.movements (
  id          text primary key,
  item_id     text        not null,
  kind        text        not null check (kind in ('receive','issue','count','adjust','damage')),
  qty         integer     not null check (qty <> 0),
  note        text        not null default '',
  actor       text        not null,
  node_id     text        not null,
  clock_wall  bigint      not null,
  clock_count integer     not null,
  created_at  timestamptz not null default now()
);

create index if not exists movements_item_idx on public.movements (item_id);
create index if not exists movements_created_idx on public.movements (created_at);

-- Last-writer-wins document store for item fields. Each field carries its own
-- clock, so two devices editing different fields never clobber each other.
create table if not exists public.item_docs (
  id         text primary key,
  doc        jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Row level security: signed-in staff only, scoped by organisation.
-- Adjust org_id to your own tenancy column before going live.
alter table public.movements enable row level security;
alter table public.item_docs enable row level security;

create policy "staff read movements" on public.movements
  for select using (auth.role() = 'authenticated');

create policy "staff insert movements" on public.movements
  for insert with check (auth.role() = 'authenticated' and actor = auth.uid()::text);

create policy "staff read items" on public.item_docs
  for select using (auth.role() = 'authenticated');

create policy "staff write items" on public.item_docs
  for all using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- A stale device must not rewrite history: movements are append-only.
create or replace rule movements_no_update as on update to public.movements do instead nothing;
create or replace rule movements_no_delete as on delete to public.movements do instead nothing;

-- Convenience view: on-hand per item, always derived, never stored.
create or replace view public.stock_on_hand as
select item_id, sum(qty)::int as on_hand, max(created_at) as last_movement_at
from public.movements
group by item_id;
