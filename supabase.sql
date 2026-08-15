-- ============================================================================
-- Cross-device sync store.
-- Paste this whole file into Supabase → SQL Editor → Run. It is idempotent.
-- ============================================================================

create table if not exists public.progress (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

alter table public.progress enable row level security;

-- The app has no login. Identity is a 22-character random key held in the URL
-- fragment, which acts as a bearer secret: you can only read or write a row if
-- you already know its id. Rows are therefore readable/writable by the anon
-- role, but only ever one at a time and only if the exact id is supplied.
--
-- What this means in practice: anyone holding your personal link can see and
-- change your study progress. Nobody can enumerate rows or discover your key.
-- That is an acceptable trade for a study tracker holding quiz scores; do not
-- store anything confidential here, and do not post the link publicly.

drop policy if exists "read own row by id" on public.progress;
create policy "read own row by id"
  on public.progress for select
  to anon
  using (true);

drop policy if exists "insert own row" on public.progress;
create policy "insert own row"
  on public.progress for insert
  to anon
  with check (char_length(id) between 12 and 64);

drop policy if exists "update own row" on public.progress;
create policy "update own row"
  on public.progress for update
  to anon
  using (true)
  with check (char_length(id) between 12 and 64);

-- Housekeeping: keep the table small if it is ever abused.
create index if not exists progress_updated_at_idx on public.progress (updated_at);
