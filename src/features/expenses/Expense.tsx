import { useState } from "react";
import { useTrip } from "../../app/context";
import {
  Amount,
  Field,
  Pick,
  Submit,
  error,
  categories,
  Avatar,
} from "../../components/ui";
import {
  minor,
  split,
  check,
  first,
  isFund,
  sum,
  usesEqualShares,
  type Entry,
  type Amounts,
} from "../../lib/finance";
import { uid } from "../../types/trip";
import { num } from "../trips/Trips";
import { upload } from "../../services/api";
export const methods = ["UPI", "Cash", "Card", "Bank transfer", "Other"];
export function localTime(date?: string) {
  const now = date ? new Date(date) : new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
const toForm = (map: Amounts = {}) =>
  Object.fromEntries(Object.entries(map).map(([k, v]) => [k, num(v)]));
export default function Expense({ entry: e }: { entry?: Entry }) {
  const { me, trip: t, stats, fmt, name, save, busy, demo, user } = useTrip();
  const ids = t.members.map((m) => m.id),
    holders = t.members.filter((m) => m.custodian).map((m) => "@" + m.id);
  const [id] = useState(uid),
    [when] = useState(() => localTime(e?.at));
  const [amount, set] = useState(num(e?.amount || 0)),
    [selected, choose] = useState(e ? Object.keys(e.share) : ids);
  const [mode, method] = useState(() =>
      e && !usesEqualShares(e) ? "Exact" : "Equal",
    ),
    [shares, edit] = useState(toForm(e?.share));
  const [payer, pick] = useState(e ? first(e.pay) : me.id),
    [payments, change] = useState(toForm(e?.pay));
  const [source, select] = useState(
    e && Object.keys(e.pay).length > 1
      ? "Multiple Payers"
      : isFund(payer)
        ? "Common Trip Fund"
        : "Personal Money",
  );
  const options = (list: string[]) =>
    list.map(
      (k) =>
        [
          k,
          name(k) +
            (isFund(k)
              ? " · " + fmt(stats.funds[k] + (e?.pay[k] ?? 0)) + " available"
              : ""),
        ] as [string, string],
    );
  const [file, attach] = useState<File>(),
    [saving, sending] = useState(false);
  let pay: Amounts = {},
    share: Amounts = {},
    n = 0,
    warning = "";
  try {
    n = minor(amount || "0");
    check(n > 0, "Enter an amount.");
    check(selected.length, "Select at least one participant.");
    share = split(
      n,
      Object.fromEntries(
        selected.map((k) => [
          k,
          mode === "Equal" ? 1 : minor(shares[k] || "0"),
        ]),
      ),
      mode,
    );
    pay =
      source === "Multiple Payers"
        ? Object.fromEntries(
            [...ids, ...holders]
              .map((k) => [k, minor(payments[k] || "0")] as const)
              .filter(([, v]) => v > 0),
          )
        : { [payer]: n };
    check(sum(pay) === n, "Payments must add up to " + fmt(n) + ".");
  } catch (err) {
    warning = (err as Error).message;
  }
  return (
    <form
      className="stack"
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (warning || saving) return;
        const f = new FormData(ev.currentTarget),
          v = (k: string) => String(f.get(k) || "").trim();
        try {
          sending(true);
          check(v("title"), "Give your expense a name.");
          const proof = (await upload(file, t.id, demo, true)) || e?.proof;
          const item: Entry = {
            id,
            kind: "Expense",
            title: v("title"),
            amount: n,
            pay,
            share,
            at:
              e && v("date") === when
                ? e.at
                : new Date(v("date")).toISOString(),
            ...(demo && { created_at: new Date().toISOString() }),
            status: "confirmed",
            category: v("category"),
            method: v("method"),
            location: v("location"),
            note: v("note"),
            author: user,
            proof,
            replaces: e?.id,
          };
          await save("post", item);
        } catch (err) {
          error(err);
        } finally {
          sending(false);
        }
      }}
    >
      <div className="two expenseFields">
        <Field
          label="What was the expense?"
          name="title"
          placeholder="Dinner, taxi, hotel…"
          required
          defaultValue={e?.title}
          maxLength={150}
        />
        <Amount
          label={"How much? · " + t.currency}
          value={amount}
          onChange={(ev) => set(ev.target.value)}
          required
        />
      </div>
      {e && n > 0 && n !== e.amount && (
        <div className="actions">
          {mode === "Exact" &&
            selected.length === Object.keys(e.share).length &&
            selected.every((k) => Object.hasOwn(e.share, k)) && (
              <button
                className="positive"
                type="button"
                onClick={() => edit(toForm(split(n, e.share)))}
              >
                Scale original shares to {fmt(n)}
              </button>
            )}
          {source === "Multiple Payers" && Object.keys(e.pay).length > 1 && (
            <button
              className="positive"
              type="button"
              onClick={() => change(toForm(split(n, e.pay)))}
            >
              Scale original payments to {fmt(n)}
            </button>
          )}
        </div>
      )}
      <fieldset>
        <legend>Who paid?</legend>
        <div className="segments">
          {["Personal Money", "Common Trip Fund", "Multiple Payers"].map(
            (s) => (
              <button
                type="button"
                key={s}
                aria-pressed={source === s}
                disabled={s === "Common Trip Fund" && !holders.length}
                onClick={() => {
                  select(s);
                  pick(s === "Common Trip Fund" ? holders[0] : me.id);
                }}
              >
                {s}
              </button>
            ),
          )}
        </div>
      </fieldset>
      {source === "Multiple Payers" ? (
        <div className="two">
          {[...ids, ...holders].map((k) => (
            <Amount
              label={name(k)}
              key={k}
              value={payments[k] || ""}
              onChange={(ev) => change({ ...payments, [k]: ev.target.value })}
            />
          ))}
        </div>
      ) : (
        <Pick
          label={isFund(payer) ? "Custodian" : "Payer"}
          items={options(isFund(payer) ? holders : ids)}
          value={payer}
          onChange={(ev) => pick(ev.target.value)}
        />
      )}
      <fieldset aria-label="Participants">
        <div className="row">
          <b>Who should share it?</b>
          <button
            className="positive"
            type="button"
            onClick={() => choose(selected.length === ids.length ? [] : ids)}
          >
            {selected.length === ids.length ? "Clear all" : "Select all"}
          </button>
        </div>
        <div className="actions mt-3">
          {t.members.map((m) => (
            <button
              className="chip"
              type="button"
              aria-pressed={selected.includes(m.id)}
              key={m.id}
              onClick={() =>
                choose(
                  selected.includes(m.id)
                    ? selected.filter((k) => k !== m.id)
                    : [...selected, m.id],
                )
              }
            >
              <Avatar m={m} />
              {m.name}
            </button>
          ))}
        </div>
      </fieldset>
      <details open={!!e}>
        <summary>Additional details & custom split</summary>
        <div className="stack pt-4">
          <Pick
            label="Split method"
            items={["Equal", "Exact", "Percentage", "Weighted"]}
            value={mode}
            onChange={(ev) => {
              method(ev.target.value);
              edit({});
            }}
          />
          {mode !== "Equal" && (
            <div className="two">
              {selected.map((k) => (
                <Amount
                  key={k}
                  label={
                    name(k) +
                    (mode === "Percentage"
                      ? " %"
                      : mode === "Weighted"
                        ? " shares"
                        : "")
                  }
                  value={shares[k] || ""}
                  onChange={(ev) => edit({ ...shares, [k]: ev.target.value })}
                />
              ))}
            </div>
          )}
          <div className="two">
            <Pick
              name="category"
              label="Category"
              items={categories}
              defaultValue={e?.category || "Miscellaneous"}
            />
            <Pick
              name="method"
              label="Payment method"
              items={methods}
              defaultValue={e?.method}
            />
          </div>
          <Field
            type="datetime-local"
            label="Date and time"
            name="date"
            defaultValue={when}
            required
          />
          <Field label="Location" name="location" defaultValue={e?.location} />
          <Field label="Description" name="note" defaultValue={e?.note} />
          <Field
            label="Receipt (image or PDF, max 5 MB)"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(ev) => attach(ev.target.files?.[0])}
          />
        </div>
      </details>
      <div className="notice" aria-live="polite">
        {warning ? (
          <p>{warning}</p>
        ) : (
          <>
            <b>
              {fmt(n)} ·{" "}
              {Object.keys(pay)
                .map((k) => name(k) + " " + fmt(pay[k]))
                .join(", ")}
            </b>
            <p>
              {selected.length} sharing ·{" "}
              {selected.map((k) => name(k) + " " + fmt(share[k])).join(", ")}
            </p>
          </>
        )}
      </div>
      <Submit disabled={!!warning || busy || saving}>
        {e ? "Save changes" : "Save Expense"}
      </Submit>
    </form>
  );
}
