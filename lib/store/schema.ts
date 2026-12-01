/** Idempotent migration, applied automatically on first DB use and by `npm run migrate`. */
export const SCHEMA_SQL = `
-- Basil & Brass RSVP Desk: idempotent migration (safe to run many times).
create table if not exists runs (
  id uuid primary key,
  event_id text not null,
  name text not null,
  capacity integer not null,
  host_email text not null,
  reminder_gap_min double precision not null,
  window_min double precision not null,
  filename text not null default '',
  uploaded_at timestamptz not null,
  first_email_at timestamptz,
  closes_at timestamptz,
  status text not null default 'open' check (status in ('open','final')),
  finalized_at timestamptz,
  clock_offset_min double precision not null default 0,
  warnings jsonb not null default '[]',
  notes jsonb not null default '[]'
);
create index if not exists runs_event_idx on runs (event_id, uploaded_at desc);
create index if not exists runs_status_idx on runs (status, closes_at);

create table if not exists guests (
  id uuid primary key,
  run_id uuid not null references runs(id) on delete cascade,
  guest_id text not null,
  name text not null,
  email text not null,
  email_lc text not null,
  is_vip boolean not null default false,
  row_order integer not null,
  token text not null unique,
  state text not null default 'PENDING',
  plus_ones integer not null default 0,
  plus_ones_certain boolean not null default false,
  confirmed_at timestamptz,
  seat_state text,
  opted_out boolean not null default false,
  silenced boolean not null default false,
  replied boolean not null default false,
  clarification_sent_at timestamptz,
  asked jsonb not null default '[]',
  reminders_sent integer not null default 0,
  seat_emails_sent integer not null default 0,
  last_seat_notice text,
  dietary jsonb not null default '[]',
  dietary_stated boolean not null default false,
  notes jsonb not null default '[]',
  last_reply_at timestamptz,
  final_status text,
  unique (run_id, guest_id)
);
create index if not exists guests_run_state_idx on guests (run_id, state);
create index if not exists guests_email_idx on guests (email_lc);
create index if not exists guests_token_idx on guests (token);

-- Dietary items per person, as a view over guests.dietary.
create or replace view dietary as
  select g.id as guest, g.run_id, d.who, d.category, d.note
  from guests g, jsonb_to_recordset(g.dietary) as d(who text, category text, note text);

create table if not exists replies (
  id uuid primary key,
  run_id uuid references runs(id) on delete cascade,
  guest uuid references guests(id) on delete cascade,
  source text not null,
  provider_message_id text unique,
  received_at timestamptz not null,
  subject text not null default '',
  raw_text text not null default '',
  cleaned_text text not null default '',
  parse_json jsonb,
  parser text,
  ignored_reason text,
  effect text,
  created_at timestamptz not null default now()
);
create index if not exists replies_run_idx on replies (run_id, received_at);
create index if not exists replies_guest_idx on replies (guest, received_at);

create table if not exists emails (
  id uuid primary key,
  run_id uuid references runs(id) on delete cascade,
  guest uuid references guests(id) on delete cascade,
  type text not null,
  idempotency_key text not null unique,
  to_addr text not null,
  intended_to text not null,
  subject text not null,
  body text not null,
  status text not null,
  provider_id text,
  error text,
  created_at timestamptz not null,
  sent_at timestamptz
);
create index if not exists emails_run_idx on emails (run_id, created_at);
create index if not exists emails_sent_idx on emails (status, sent_at);
create index if not exists emails_provider_idx on emails (provider_id);

create table if not exists uploads (
  id uuid primary key,
  filename text not null,
  ok boolean not null,
  run_id uuid,
  errors jsonb not null default '[]',
  warnings jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table if not exists ai_cache (
  hash text primary key,
  result jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists tick_log (
  id bigserial primary key,
  source text not null,
  run_id uuid,
  at timestamptz not null default now(),
  result jsonb
);

alter table guests add column if not exists thread_id text;
alter table guests add column if not exists thread_subject text;
alter table guests add column if not exists last_message_id text;
alter table guests add column if not exists thread_refs text;
alter table guests add column if not exists reply_backs integer not null default 0;
create index if not exists guests_thread_idx on guests (thread_id);

create table if not exists gmail_seen (
  message_id text primary key,
  processed_at timestamptz not null default now()
);

create table if not exists locks (
  key text primary key,
  owner text not null,
  expires_at timestamptz not null
);
`;

export const SCHEMA_STATEMENTS: string[] = SCHEMA_SQL.split(/;\s*\n/)
  .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
  .filter(Boolean);
