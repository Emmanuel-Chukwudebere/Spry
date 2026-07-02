-- Enable RLS
alter table profiles     enable row level security;
alter table accounts     enable row level security;
alter table categories   enable row level security;
alter table transactions enable row level security;
alter table budgets      enable row level security;
alter table goals        enable row level security;

-- profiles: a user sees only their own row
create policy "own profile" on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- generic owner policy for the rest
create policy "own accounts"     on accounts     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own categories"   on categories   for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own transactions" on transactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own budgets"      on budgets      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own goals"        on goals        for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- auto-create a profile + seed default categories on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  insert into public.categories (user_id, name, kind) values
    (new.id, 'Salary', 'income'),
    (new.id, 'Other Income', 'income'),
    (new.id, 'Groceries', 'expense'),
    (new.id, 'Dining', 'expense'),
    (new.id, 'Transport', 'expense'),
    (new.id, 'Bills', 'expense'),
    (new.id, 'Shopping', 'expense'),
    (new.id, 'Other', 'expense');
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
