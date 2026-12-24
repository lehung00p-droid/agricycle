import { PGlite } from "@electric-sql/pglite";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";
import path from "node:path";

/** Giả lập phần Supabase (auth, storage, role) để chạy migration thật trên PGlite. */
const STUB = fs.readFileSync(path.resolve(__dirname, "supabase-stub.sql"), "utf8");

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
