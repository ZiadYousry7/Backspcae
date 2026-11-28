-- Minimal stand-in for the parts of Supabase the migrations rely on, so the
-- schema and RLS can be tested on plain PostgreSQL (CI or a laptop).
-- NOT applied to real Supabase projects (they already provide all of this).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true),
                         nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase's defaults: table privileges are broad; RLS is what protects data.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create or replace function auth.email() returns text language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.email', true),
                         nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email'), '')
$$;
create table auth.users (id uuid primary key, email text);
-- Supabase creates this publication for Realtime.
create publication supabase_realtime;
