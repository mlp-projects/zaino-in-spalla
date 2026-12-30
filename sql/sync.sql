-- Zaino in Spalla: progressi uguali su più dispositivi, con un codice.
-- Si può rieseguire senza danni. Incollalo in Supabase > SQL Editor > Run.
-- Nessun accesso diretto alla tabella: si passa solo dalle due funzioni, e serve il codice.
create table if not exists progressi(
  codice text primary key check (codice ~ '^[A-HJ-NP-Z2-9]{8}$'),
  ver int not null default 1,
  dati jsonb not null,
  creato timestamptz not null default now(),
  usato timestamptz not null default now()
);
alter table progressi enable row level security;
revoke all on progressi from anon, authenticated;

create or replace function sync_get(p_codice text) returns json
language plpgsql security definer set search_path = public as $$
declare r progressi;
begin
  update progressi set usato = now() where codice = p_codice returning * into r;
  if not found then raise exception 'CODICE_SBAGLIATO'; end if;
  return json_build_object('ver', r.ver, 'dati', r.dati);
end $$;

-- p_ver 0 = codice nuovo; altrimenti scrive solo se nel frattempo nessun altro ha scritto
create or replace function sync_put(p_codice text, p_ver int, p_dati jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if jsonb_typeof(p_dati) <> 'object' or length(p_dati::text) > 300000 then raise exception 'DATI_NON_VALIDI'; end if;
  if p_ver = 0 then
    if (select count(*) from progressi) >= 5000 then raise exception 'SPAZIO_FINITO'; end if;
    insert into progressi(codice, dati) values (p_codice, p_dati) on conflict do nothing returning ver into v;
    if v is null then raise exception 'CODICE_OCCUPATO'; end if;
  else
    update progressi set dati = p_dati, ver = ver + 1, usato = now() where codice = p_codice and ver = p_ver returning ver into v;
  end if;
  return json_build_object('ver', v);  -- ver nullo: qualcun altro ha scritto prima, si rilegge e si riprova
end $$;

revoke execute on function sync_get(text), sync_put(text, int, jsonb) from public, anon, authenticated;
grant execute on function sync_get(text), sync_put(text, int, jsonb) to anon;
notify pgrst, 'reload schema';
