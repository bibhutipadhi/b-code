create table if not exists public.conversations (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  updated_at timestamptz not null default now(),
  messages jsonb not null default '[]'::jsonb
);

alter table public.conversations enable row level security;

create policy "Users can read their own conversations"
  on public.conversations for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own conversations"
  on public.conversations for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own conversations"
  on public.conversations for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own conversations"
  on public.conversations for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.saved_jokes (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id text not null references public.conversations (id) on delete cascade,
  conversation_title text not null,
  joke jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.saved_jokes enable row level security;

create policy "Users can read their own saved jokes"
  on public.saved_jokes for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can save their own jokes"
  on public.saved_jokes for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own saved jokes"
  on public.saved_jokes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own saved jokes"
  on public.saved_jokes for delete to authenticated
  using ((select auth.uid()) = user_id);
