-- ============================================================
--  Схема бази для сайту СТО «АвтоПрестиж» (Supabase / PostgreSQL)
--  Вставте весь файл у Supabase → SQL Editor → Run.
--  ПЕРЕД запуском замініть owner@example.com на email власника (внизу файлу).
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- Таблиці ----------
create table if not exists public.bookings (
  id           uuid primary key default gen_random_uuid(),
  service_id   text not null,
  service_name text not null,
  day          date not null,
  start_min    int  not null check (start_min between 0 and 1439),
  end_min      int  not null check (end_min > start_min and end_min <= 1440),
  name         text not null check (char_length(name)  between 2 and 80),
  phone        text not null check (char_length(phone) between 7 and 25),
  status       text not null default 'new' check (status in ('new','confirmed','done','cancelled')),
  created_at   timestamptz not null default now()
);
create index if not exists bookings_day_idx on public.bookings (day);

create table if not exists public.closed_days (day date primary key);

-- Налаштування сайту, які змінює власник (поверх config.js)
create table if not exists public.site_config (
  id         int primary key check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.site_config (id) values (1) on conflict do nothing;

-- Правила запису (мають збігатися з boxes і bufferMinutes у config.js)
create table if not exists public.booking_rules (
  id         int primary key check (id = 1),
  boxes      int not null default 2 check (boxes between 1 and 50),
  buffer_min int not null default 15 check (buffer_min between 0 and 240)
);
insert into public.booking_rules (id) values (1) on conflict do nothing;

-- Хто є власником (email, яким він входить у кабінет)
create table if not exists public.owners (email text primary key);

-- ---------- Допоміжна функція ----------
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.owners where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ---------- Захист рядків (RLS) ----------
alter table public.bookings      enable row level security;
alter table public.closed_days   enable row level security;
alter table public.site_config   enable row level security;
alter table public.booking_rules enable row level security;
alter table public.owners        enable row level security;

drop policy if exists "public read closed_days" on public.closed_days;
create policy "public read closed_days" on public.closed_days for select using (true);
drop policy if exists "public read site_config" on public.site_config;
create policy "public read site_config" on public.site_config for select using (true);

drop policy if exists "owner bookings" on public.bookings;
create policy "owner bookings" on public.bookings for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner closed_days" on public.closed_days;
create policy "owner closed_days" on public.closed_days for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner site_config" on public.site_config;
create policy "owner site_config" on public.site_config for all to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "owner booking_rules" on public.booking_rules;
create policy "owner booking_rules" on public.booking_rules for all to authenticated using (public.is_owner()) with check (public.is_owner());
-- таблиця owners: без політик — клієнти її не бачать

-- ---------- Відкрита функція: зайняті інтервали (без імен і телефонів) ----------
create or replace function public.busy_slots(from_day date, to_day date)
returns table (day date, start_min int, end_min int)
language sql stable security definer set search_path = public as $$
  select b.day, b.start_min, b.end_min
  from public.bookings b
  where b.status <> 'cancelled' and b.day between from_day and to_day;
$$;

-- ---------- Відкрита функція: створити запис (перевірка зайнятості на сервері) ----------
create or replace function public.create_booking(
  p_service_id text, p_service_name text, p_day date,
  p_start int, p_dur int, p_name text, p_phone text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_boxes int; v_buf int; v_end int; v_new_end int; v_id uuid; t int; cnt int;
begin
  if p_day < current_date - 1 or p_day > current_date + 90 then
    raise exception 'bad_day';
  end if;
  if p_dur < 15 or p_dur > 600 or p_start < 0 or p_start + p_dur > 1440 then
    raise exception 'bad_time';
  end if;
  if exists (select 1 from public.closed_days where day = p_day) then
    raise exception 'slot_busy';
  end if;

  select boxes, buffer_min into v_boxes, v_buf from public.booking_rules where id = 1;
  v_end := p_start + p_dur;
  v_new_end := v_end + v_buf;

  -- один запис за раз на день, щоб два клієнти не зайняли той самий час
  perform pg_advisory_xact_lock(hashtext('booking:' || p_day::text));

  -- у кожній точці початку (мій початок + початки сусідів усередині мого інтервалу)
  -- кількість активних записів не повинна досягати кількості боксів
  for t in
    select p_start
    union
    select b.start_min from public.bookings b
    where b.day = p_day and b.status <> 'cancelled'
      and b.start_min >= p_start and b.start_min < v_new_end
  loop
    select count(*) into cnt from public.bookings b
    where b.day = p_day and b.status <> 'cancelled'
      and b.start_min <= t and t < b.end_min + v_buf;
    if cnt >= v_boxes then
      raise exception 'slot_busy';
    end if;
  end loop;

  insert into public.bookings (service_id, service_name, day, start_min, end_min, name, phone)
  values (left(p_service_id, 60), left(p_service_name, 120), p_day, p_start, v_end, btrim(p_name), btrim(p_phone))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.busy_slots(date, date) from public;
revoke all on function public.create_booking(text, text, date, int, int, text, text) from public;
grant execute on function public.busy_slots(date, date) to anon, authenticated;
grant execute on function public.create_booking(text, text, date, int, int, text, text) to anon, authenticated;

-- ---------- Фото для кабінету власника (Storage) ----------
insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict (id) do nothing;
drop policy if exists "owner upload photos" on storage.objects;
create policy "owner upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_owner());
drop policy if exists "owner update photos" on storage.objects;
create policy "owner update photos" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and public.is_owner());
drop policy if exists "owner delete photos" on storage.objects;
create policy "owner delete photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_owner());

-- ---------- ВЛАСНИК: вкажіть свій email ----------
insert into public.owners (email) values ('owner@example.com') on conflict do nothing;
