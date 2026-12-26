import { createClient } from "@supabase/supabase-js";
import { get, set, update, del, entries as pairs } from "idb-keyval";
import { type Trip, type Member, uid } from "../types/trip";
import { sample } from "../features/trips/demo";
import { calculate, check, validateChange, type Entry } from "../lib/finance";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db = url && key ? createClient(url, key) : null;
export async function command(
  op: string,
  t: string | null,
  d: object = {},
): Promise<string> {
  check(db, "Connect a Supabase project first.");
  const { data, error } = await db.rpc("command", { op, t, d });
  if (error) throw error;
  return data;
}
const channel = new BroadcastChannel("tripsplit");
export function watch(fn: () => void) {
  channel.onmessage = fn;
  return () => {
    channel.onmessage = null;
  };
}
export type Profile = {
  id: string;
  name: string;
  avatar?: string;
  upi?: string;
};
export type Home = {
  trips: Trip[];
  profile: Profile;
  alerts: { message: string; created_at: string }[];
};
const fixture = (): Home => ({
  profile: { name: "Aarav", id: "A", avatar: "/faces.webp#0" },
  trips: [sample()],
  alerts: [],
});
export async function load(
  user: string,
  demo: boolean,
  fallback: Profile,
): Promise<Home> {
  if (demo) return (await get<Home>("sandbox")) ?? fixture();
  if (!navigator.onLine) {
    const cached = await get<Home>("cache:" + user);
    check(cached, "Open this trip online first.");
    return cached;
  }
  const [index, profile, alerts] = await Promise.all([
    db!.from("trips").select("id").order("created_at", { ascending: false }),
    db!.from("profiles").select("*").maybeSingle(),
    db!
      .from("notifications")
      .select("message,created_at")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);
  if (index.error || profile.error || alerts.error)
    throw index.error || profile.error || alerts.error;
  if (!profile.data) await command("profile", null, fallback);
  const trips = await Promise.all(
    (index.data ?? []).map(async (r) => {
      const result = await db!.rpc("snapshot", { t: r.id });
      if (result.error) throw result.error;
      return result.data as Trip;
    }),
  );
  const home = {
    trips: trips.filter(Boolean),
    profile: profile.data || fallback,
    alerts: alerts.data || [],
  };
  await set("cache:" + user, home);
  return home;
}
export async function signOut(user: string) {
  await db?.auth.signOut();
  await del("cache:" + user);
}
export async function sandbox(op: string, t: string, d: object) {
  await update<Home>("sandbox", (previous) => {
    const home = previous || fixture();
    if (op === "reset") return fixture();
    if (op === "create") {
      home.trips.unshift(d as Trip);
      return home;
    }
    if (op === "profile") {
      Object.assign(home.profile, d);
      for (const trip of home.trips)
        Object.assign(
          trip.members.find((m) => m.user_id === "A")!,
          d,
          { id: trip.members.find((m) => m.user_id === "A")!.id },
        );
      return home;
    }
    const trip = home.trips.find((x) => x.id === t);
    check(trip, "Unknown trip.");
    const ids = trip.members.map((m) => m.id),
      stats = calculate(ids, trip.entries);
    const id = (d as Entry).id;
    check(!trip.completed || op === "archive", "This trip is complete.");
    switch (op) {
      case "post":
        if (!trip.entries.some((e) => e.id === id))
          trip.entries = validateChange(ids, trip.entries, d as Entry);
        break;
      case "confirm":
      case "reject":
      case "reverse": {
        const item = trip.entries.find((e) => e.id === id)!;
        check(
          item.status === (op === "reverse" ? "confirmed" : "pending"),
          "Status already changed.",
        );
        if (op === "confirm")
          validateChange(
            ids,
            trip.entries.filter((e) => e.id !== id),
            item,
          );
        item.status =
          op === "confirm"
            ? "confirmed"
            : op === "reject"
              ? "rejected"
              : "reversed";
        calculate(ids, trip.entries);
        break;
      }
      case "member": {
        const m = d as Member;
        check(
          m.custodian || !stats.funds["@" + id],
          "Transfer remaining money first.",
        );
        const old = trip.members.find((x) => x.id === id);
        if (old) Object.assign(old, m);
        else trip.members.push(m);
        break;
      }
      case "complete":
        check(
          !stats.plan.length &&
            !trip.entries.some((e) => e.status === "pending"),
          "Resolve all pending payments and balances first.",
        );
        trip.completed = true;
        break;
      case "archive":
        trip.archived = !trip.archived;
        break;
      case "settings":
      case "budget":
        Object.assign(trip, d);
        break;
      default:
        throw Error("This action needs a connected account.");
    }
    home.alerts.unshift({
      message: trip.name + " · " + ((d as Entry).title || op),
      created_at: new Date().toISOString(),
    });
    trip.revision++;
    return home;
  });
  channel.postMessage("refresh");
  return t;
}
export type Draft = {
  trip: string;
  entry: Entry;
  user: string;
  failure?: string;
};
const draftKey = (d: Draft) => "outbox:" + d.user + ":" + d.entry.id;
export const queue = (d: Draft) => set(draftKey(d), d);
export const discard = (d: Draft) => del(draftKey(d));
export async function pending(user: string) {
  return (await pairs<string, Draft>())
    .filter(([k]) => k.startsWith("outbox:" + user + ":"))
    .map(([, d]) => d);
}
export async function flush(user: string, send = command) {
  for (const draft of await pending(user)) {
    try {
      await send("post", draft.trip, draft.entry);
      await discard(draft);
    } catch (e) {
      draft.failure = (e as Error).message || "Sync failed";
      await queue(draft);
    }
  }
}
export async function upload(
  file: File | undefined,
  folder: string,
  demo: boolean,
  proof = false,
) {
  if (!file?.size) return;
  check(file.size <= (proof ? 5 : 3) * 1048576, "File too large.");
  if (demo)
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  check(
    navigator.onLine,
    "Attach a file when online or remove it to save offline.",
  );
  const bucket = db!.storage.from(proof ? "proofs" : "pictures");
  const { data, error } = await bucket.upload(folder + "/" + uid(), file);
  if (error) throw error;
  return proof ? data.path : bucket.getPublicUrl(data.path).data.publicUrl;
}
export async function attachment(path: string, demo: boolean) {
  if (demo) return path;
  const { data, error } = await db!.storage
    .from("proofs")
    .createSignedUrl(path, 120);
  if (error) throw error;
  return data.signedUrl;
}
