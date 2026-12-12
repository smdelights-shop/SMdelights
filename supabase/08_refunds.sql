-- =============================================================================
-- SM Delights — 08: refunds
-- Run once in Supabase -> SQL Editor (after 01–07). Safe to re-run.
--
--   * One row per refund. Online orders are refunded through Razorpay from the
--     admin order page (or the Razorpay dashboard — the webhook records those too);
--     cash / UPI-at-pickup refunds are paid back by hand and recorded in admin.
--   * Written only by the server (service role). Admins can read them.
-- =============================================================================

create table if not exists public.refunds (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references public.orders(id) on delete cascade,
  amount_paise        int not null check (amount_paise > 0),
  method              text not null check (method in ('razorpay', 'manual')),
  status              text not null default 'pending' check (status in ('pending', 'processed', 'failed')),
  razorpay_refund_id  text unique,
  razorpay_payment_id text,
  reason              text check (reason is null or length(reason) <= 300),
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists refunds_order_idx on public.refunds(order_id);

drop trigger if exists refunds_updated_at on public.refunds;
create trigger refunds_updated_at before update on public.refunds
  for each row execute function public.set_updated_at();

alter table public.refunds enable row level security;
revoke all on public.refunds from anon;
grant select on public.refunds to authenticated;
drop policy if exists smd_refunds_admin_read on public.refunds;
create policy smd_refunds_admin_read on public.refunds
  for select using ((select public.is_admin()));

-- ---------- Check ---------------------------------------------------------------
select count(*) as refunds from public.refunds;
