import { PGlite } from "@electric-sql/pglite";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";
import path from "node:path";

/** Giả lập phần Supabase (auth, storage, role) để chạy migration thật trên PGlite. */
const STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema extensions;
create extension pgcrypto with schema extensions;
create schema auth;
create schema storage;
grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  instance_id uuid, aud text, role text, email text, encrypted_password text,
  email_confirmed_at timestamptz, raw_app_meta_data jsonb,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
create table storage.buckets (id text primary key, name text, public boolean,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
grant select, insert, update, delete on storage.objects to anon, authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)] $$;
`;

export async function createDb(opts: { seed?: boolean } = {}): Promise<PGlite> {
  const db = new PGlite({ extensions: { unaccent, pg_trgm, pgcrypto } });
  await db.exec(STUB);
  await db.exec("set search_path = public, extensions;");
  const dir = path.resolve(__dirname, "../../supabase/migrations");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    try {
      await db.exec(fs.readFileSync(path.join(dir, f), "utf8"));
    } catch (e) {
      throw new Error(`Migration ${f} lỗi: ${(e as Error).message}`);
    }
  }
  if (opts.seed) {
    await db.exec(fs.readFileSync(path.resolve(__dirname, "../../supabase/seed.sql"), "utf8"));
  }
  return db;
}

/** Chạy truy vấn với tư cách người dùng (RLS áp dụng). uid = null -> anon. */
export async function asUser<T = Record<string, unknown>>(
  db: PGlite,
  uid: string | null,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ""]);
    const r = await tx.query(sql, params);
    return r.rows as T[];
  });
}

/** Chạy với quyền postgres (bỏ qua RLS) để dựng dữ liệu. */
export async function admin<T = Record<string, unknown>>(db: PGlite, sql: string, params: unknown[] = []): Promise<T[]> {
  const r = await db.query(sql, params);
  return r.rows as T[];
}

export async function createUser(db: PGlite, role: "buyer" | "farmer", name: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`,
    [`${name.replace(/\s/g, "").toLowerCase()}-${Math.random().toString(36).slice(2, 8)}@test.local`, JSON.stringify({ full_name: name, role, phone: "0900000000" })]
  );
  return r.rows[0].id;
}

export async function expectError(p: Promise<unknown>, pattern: RegExp) {
  let msg = "";
  try {
    await p;
  } catch (e) {
    msg = (e as Error).message;
  }
  if (!pattern.test(msg)) throw new Error(`Mong đợi lỗi khớp ${pattern}, nhận: "${msg || "không lỗi"}"`);
}

export const ADDRESS = { full_name: "Nguyen Van A", phone: "0912345678", address: "12 Duong Lang, Ha Noi" };
