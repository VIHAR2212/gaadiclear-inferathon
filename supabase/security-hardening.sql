-- GaadiClear security hardening for Supabase (run once in the SQL editor).
-- Safe to re-run. Review table/column names against your schema first.

-- 1. Durable replay & double-release guards.
--    /api/approve uses a deterministic receipt_id per deal for RELEASE_ESCROW and
--    /api/escrow/verify uses a deterministic receipt_id per (order, payment).
--    A unique key turns a second insert into a 23505 conflict, which the API maps to HTTP 409,
--    even when requests land on different serverless instances.
create unique index if not exists approval_receipts_receipt_id_key
  on public.approval_receipts (receipt_id);

-- 2. Share codes must be unique (case-insensitive).
create unique index if not exists deal_cases_share_code_key
  on public.deal_cases (upper(share_code));

-- 3. Append-only ledgers: block UPDATE and DELETE for every role, including service_role.
create or replace function public.gaadiclear_block_ledger_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'GaadiClear ledgers are append-only (% on %)', tg_op, tg_table_name;
end;
$$;

drop trigger if exists approval_receipts_append_only on public.approval_receipts;
create trigger approval_receipts_append_only
  before update or delete on public.approval_receipts
  for each row execute function public.gaadiclear_block_ledger_mutation();

drop trigger if exists case_audit_logs_append_only on public.case_audit_logs;
create trigger case_audit_logs_append_only
  before update or delete on public.case_audit_logs
  for each row execute function public.gaadiclear_block_ledger_mutation();

-- 4. Row Level Security: the browser anon key must not read or write these tables directly.
--    All access goes through the Next.js API routes using the service-role key, which bypasses
--    RLS. With RLS enabled and no policies, anon/authenticated clients get nothing.
alter table public.deal_cases enable row level security;
alter table public.approval_receipts enable row level security;
alter table public.case_audit_logs enable row level security;
