import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { calculate } from "../lib/finance";
import type { Trip } from "../types/trip";
it("executes migrations, checks RLS, confirmations, idempotency and concurrent spending", async () => {
  const db = new PGlite();
  const ids = [
      "10000000-0000-4000-8000-000000000001",
      "10000000-0000-4000-8000-000000000002",
      "10000000-0000-4000-8000-000000000003",
      "10000000-0000-4000-8000-000000000004",
      "10000000-0000-4000-8000-000000000005",
    ],
    [A, B, C, , T] = ids;
  const user = crypto.randomUUID(),
    other = crypto.randomUUID();
  try {
    await db.exec(`create role anon;create role authenticated; create schema auth;create schema storage;create publication supabase_realtime;
 create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub')::uuid$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 insert into auth.users(id) values ('${user}');
 create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,owner_id text);`);
    const migrations = readdirSync("supabase/migrations")
      .filter((file) => file.endsWith(".sql"))
      .sort()
      .map((file) => "migrations/" + file);
    for (const path of [...migrations, "seed.sql"])
      await db.exec(readFileSync("supabase/" + path, "utf8"));
    const permissions = await db.query(`
      select p.proname, p.prosecdef as privileged,
        has_function_privilege('anon',p.oid,'execute') as anonymous
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname in ('command','snapshot')
      order by p.proname`);
    expect(permissions.rows).toEqual([
      { proname: "command", privileged: false, anonymous: false },
      { proname: "snapshot", privileged: false, anonymous: false },
    ]);
    const act = async (id: string) =>
      db.exec("set request.jwt.claim.sub='" + id + "';set role authenticated");
    const read = async () =>
      (await db.query<{ data: Trip }>("select snapshot($1) data", [T])).rows[0]
        .data;
    const cmd = async (op: string, d: object, t = T) =>
      (
        await db.query<{ result: string }>("select command($1,$2,$3) result", [
          op,
          t,
          JSON.stringify(d),
        ])
      ).rows[0].result;
    await db.exec("insert into auth.users(id) values ('" + other + "')");
    await act(user);
    const state = () =>
      read().then((r) => calculate(ids.slice(0, 4), r.entries));
    expect(await state()).toMatchObject({
      spent: 360000,
      fund: 60000,
      members: { [A]: { net: 140000 }, [B]: { net: 50000 } },
    });
    const code = await cmd("invite", { id: B });
    await act(other);
    expect(await read()).toBeNull();
    await expect(db.exec("delete from ledger_entries")).rejects.toThrow();
    await cmd("profile", { name: "B" });
    await cmd("join", {}, code);
    await expect(cmd("complete", {})).rejects.toThrow();
    const pay = {
      id: crypto.randomUUID(),
      kind: "Settlement",
      title: "Payment",
      pay: { [C]: 100 },
      share: { [A]: 100 },
      amount: 100,
      at: new Date().toISOString(),
      status: "confirmed",
    };
    await cmd("post", pay);
    await cmd("post", pay);
    expect((await read()).entries.length).toBe(7);
    await expect(cmd("confirm", pay)).rejects.toThrow();
    // Each edit consumes only its immediate predecessor, even after many saves.
    const original = (await read()).entries.find((e) => e.kind === "Expense")!;
    const unauthorized = {
      ...original,
      id: crypto.randomUUID(),
      replaces: original.id,
    };
    await expect(cmd("post", unauthorized)).rejects.toThrow();
    await act(user);
    let currentId = original.id;
    for (let i = 1; i <= 30; i++) {
      const revision = {
        ...original,
        id: crypto.randomUUID(),
        title: "Edit " + i,
        replaces: currentId,
      };
      await cmd("post", revision);
      await cmd("post", revision);
      currentId = revision.id;
    }
    await expect(cmd("post", unauthorized)).rejects.toThrow();
    const edited = await read();
    expect(edited.entries.filter((e) => e.status === "reversed")).toHaveLength(
      30,
    );
    expect(edited.entries.find((e) => e.id === currentId)).toMatchObject({
      status: "confirmed",
      title: "Edit 30",
    });
    expect(await state()).toMatchObject({ spent: 360000, fund: 60000 });
    await cmd("confirm", pay);
    expect((await state()).members[C].net).toBe(-39900);
    const spend = () =>
      cmd("post", {
        ...pay,
        id: crypto.randomUUID(),
        kind: "Expense",
        category: "Food",
        amount: 40000,
        pay: { ["@" + A]: 40000 },
        share: { [C]: 40000 },
      });
    expect(
      (await Promise.allSettled([spend(), spend()])).filter(
        (r) => r.status === "fulfilled",
      ),
    ).toHaveLength(1);
    expect((await state()).fund).toBe(20000);
    const current = await read();
    const expense = current.entries.find(
      (e) => e.kind === "Expense" && e.amount === 40000 && e.pay["@" + A],
    )!;
    await expect(
      cmd("post", { ...expense, id: crypto.randomUUID(), amount: 20 }),
    ).rejects.toThrow();
    const refund = {
      ...expense,
      id: crypto.randomUUID(),
      kind: "Refund",
      original: expense.id,
    };
    await cmd("post", refund);
    await expect(
      cmd("post", { ...refund, id: crypto.randomUUID() }),
    ).rejects.toThrow();
    await expect(cmd("reverse", { id: expense.id })).rejects.toThrow();
    await expect(cmd("complete", {})).rejects.toThrow();
    for (const p of (await state()).plan) {
      const item = {
        ...pay,
        id: crypto.randomUUID(),
        pay: { [p.from]: p.amount },
        share: { [p.to]: p.amount },
        amount: p.amount,
        kind: p.from.startsWith("@") ? "Fund payout" : "Settlement",
        status: "pending",
      };
      await cmd("post", item);
      if (p.to === B) await act(other);
      await cmd("confirm", { id: item.id });
      await act(user);
    }
    expect(await state()).toMatchObject({ fund: 0, spent: 360000, plan: [] });
    await cmd("complete", {});
    await expect(spend()).rejects.toThrow();
  } finally {
    await db.close();
  }
}, 60000);
