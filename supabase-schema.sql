-- ==========================================================================
-- Schema & RLS cho Thiệp mời tốt nghiệp (Quyên Đàm)
-- Cách dùng: Mở Supabase Dashboard -> SQL Editor -> New query -> Dán & Run
-- ==========================================================================

-- 1. Bảng lưu phản hồi xác nhận tham dự (RSVP)
create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  attending text not null check (attending in ('YES', 'MAYBE', 'NO')),
  party_size integer not null default 1 check (party_size between 1 and 6),
  wish text check (wish is null or char_length(wish) <= 1000),
  created_at timestamptz not null default now()
);

-- 2. Bảng lưu bút / tường lời chúc công khai
create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  message text not null check (char_length(trim(message)) between 1 and 1000),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);

-- Index sắp xếp lời chúc mới nhất nhanh hơn
create index if not exists wishes_visible_created_idx
  on public.wishes (created_at desc)
  where is_hidden = false;

-- 3. Bật Row Level Security (RLS) để bảo vệ dữ liệu
alter table public.rsvps enable row level security;
alter table public.wishes enable row level security;

-- Xóa policy cũ nếu chạy lại script nhiều lần
drop policy if exists "allow_public_insert_rsvps" on public.rsvps;
drop policy if exists "allow_public_read_wishes" on public.wishes;
drop policy if exists "allow_public_insert_wishes" on public.wishes;

-- RSVP: Khách chỉ được gửi (INSERT). Không cho đọc công khai (chủ thiệp xem trong Table Editor).
create policy "allow_public_insert_rsvps"
  on public.rsvps
  for insert
  to anon, authenticated
  with check (true);

-- Lời chúc: Khách được đọc các lời chúc không bị ẩn (is_hidden = false).
create policy "allow_public_read_wishes"
  on public.wishes
  for select
  to anon, authenticated
  using (is_hidden = false);

-- Lời chúc: Khách được gửi lời chúc mới (mặc định is_hidden = false).
create policy "allow_public_insert_wishes"
  on public.wishes
  for insert
  to anon, authenticated
  with check (is_hidden = false);
