import { useState } from "react";
import { Pencil } from "lucide-react";
import { useTrip } from "../../app/context";
import {
  Btn,
  Field,
  Pick,
  Amount,
  Submit,
  error,
  Empty,
  BadgeIcon,
  categories,
} from "../../components/ui";
import {
  first,
  isFund,
  owner,
  minor,
  check,
  refundable,
  split,
  type Entry,
} from "../../lib/finance";
import { uid } from "../../types/trip";
import { attachment } from "../../services/api";

function canEdit(
  e: Entry,
  completed: boolean,
  admin: boolean,
  user: string,
  refunded: boolean,
) {
  return (
    !completed &&
    e.kind === "Expense" &&
    e.status === "confirmed" &&
    (admin || e.author === user) &&
    !refunded
  );
}

function EditHistory({ entry, entries }: { entry: Entry; entries: Entry[] }) {
  const { fmt, open } = useTrip();
  const byId = new Map(entries.map((item) => [item.id, item]));
  const versions: Entry[] = [];
  let prior = entry.replaces && byId.get(entry.replaces);
  while (prior && versions.length < entries.length) {
    versions.push(prior);
    prior = prior.replaces && byId.get(prior.replaces);
  }
  if (!versions.length) return null;
  return (
    <details>
      <summary>Edit history ({versions.length})</summary>
      {versions.map((version, i) => (
        <button
          key={version.id}
          className="listRow"
          onClick={() => open("Details", { entry: version })}
        >
          <span className="min-w-0">
            <b>{version.title}</b>
            <small className="block">
              {version.replaces
                ? "Version " + (versions.length - i)
                : "Original"}
              {version.created_at &&
                " · " + new Date(version.created_at).toLocaleString()}
            </small>
          </span>
          <b className="ml-auto">{fmt(version.amount)}</b>
        </button>
      ))}
    </details>
  );
}

export function Rows({
  entries,
  group = false,
  editable = false,
}: {
  entries: Entry[];
  group?: boolean;
  editable?: boolean;
}) {
  const { fmt, name, open, trip, admin, user } = useTrip();
  if (!entries.length) return <Empty>No matching activity yet.</Empty>;
  const refunded = new Set(
    editable
      ? trip.entries
          .filter((e) => e.kind === "Refund" && e.status === "confirmed")
          .map((e) => e.original)
      : [],
  );
  const day = (e: Entry) =>
    new Date(e.at).toLocaleDateString(undefined, { dateStyle: "medium" });
  return entries.map((e, i) => (
    <div key={e.id}>
      {group && (!i || day(e) !== day(entries[i - 1])) && (
        <h3 className="mt-5">{day(e)}</h3>
      )}
      <div className="flex items-center gap-2">
        <button
          className="listRow min-w-0"
          onClick={() => open("Details", { entry: e })}
        >
          <BadgeIcon category={e.category || e.kind} />
          <span className="min-w-0">
            <b>{e.title}</b>
            <small className="block">
              {Object.keys(e.pay).map(name).join(", ")} →{" "}
              {Object.keys(e.share).map(name).join(", ")}
            </small>
            <small>
              {new Date(e.at).toLocaleString()} · {e.category || e.kind}
              {e.replaces && " · Edited"}
            </small>
          </span>
          <span className="ml-auto text-right">
            <b>{fmt(e.amount)}</b>
            {e.status !== "confirmed" && (
              <small className="block">{e.status}</small>
            )}
          </span>
        </button>
        {editable &&
          canEdit(e, trip.completed, admin, user, refunded.has(e.id)) && (
            <Btn
              size="sm"
              variant="outline"
              aria-label={"Edit " + e.title}
              onClick={() => open("Edit expense", { entry: e })}
            >
              <Pencil />
              <span className="hidden sm:inline">Edit</span>
            </Btn>
          )}
      </div>
    </div>
  ));
}
export function History() {
  const { trip: t, page, open, drafts, name, fmt } = useTrip(),
    expenses = page === "expenses";
  const [search, query] = useState(""),
    [member, person] = useState("All"),
    [category, cat] = useState("All"),
    [source, via] = useState("All"),
    [date, when] = useState(""),
    [sort, order] = useState("Latest");
  const replaced = new Set(t.entries.map((e) => e.replaces));
  const all = t.entries.filter(
    (e) =>
      (!expenses ||
        (["Expense", "Refund"].includes(e.kind) && !replaced.has(e.id))) &&
      [e.title, e.kind, e.note]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (member === "All" ||
        Object.keys({ ...e.pay, ...e.share }).some(
          (k) => owner(k) === member,
        )) &&
      (category === "All" || e.category === category) &&
      (!date || new Date(e.at).toLocaleDateString("sv-SE") === date) &&
      (source === "All" ||
        (source === "Multiple"
          ? Object.keys(e.pay).length > 1
          : Object.keys(e.pay).some((k) => isFund(k) === (source === "Fund")))),
  );
  all.sort((a, b) =>
    sort === "Amount"
      ? b.amount - a.amount
      : (sort === "Latest" ? -1 : 1) * a.at.localeCompare(b.at),
  );
  return (
    <>
      <div className="row wrap">
        <h1>{expenses ? "Expenses" : "Transactions"}</h1>
        {!t.completed && (
          <Btn
            onClick={() => open(expenses ? "Add Expense" : "Record Transfer")}
          >
            {expenses ? "Add Expense" : "Record Transfer"}
          </Btn>
        )}
      </div>
      <section className="card stack">
        <Field
          label="Search"
          placeholder="Title, type or notes"
          value={search}
          onChange={(e) => query(e.target.value)}
        />
        <details>
          <summary>Filter and sort</summary>
          <div className="two mt-3">
            <Pick
              label="Member"
              items={[
                "All",
                ...t.members.map((m) => [m.id, name(m.id)] as [string, string]),
              ]}
              onChange={(e) => person(e.target.value)}
            />
            <Pick
              label="Category"
              items={["All", ...categories]}
              onChange={(e) => cat(e.target.value)}
            />
            <Pick
              label="Payment source"
              items={["All", "Personal", "Fund", "Multiple"]}
              onChange={(e) => via(e.target.value)}
            />
            <Field
              label="Date"
              type="date"
              onChange={(e) => when(e.target.value)}
            />
            <Pick
              label="Sort by"
              items={["Latest", "Oldest", "Amount"]}
              onChange={(e) => order(e.target.value)}
            />
          </div>
        </details>
        {drafts
          .filter((d) => d.trip === t.id)
          .map((d) => (
            <button
              key={d.entry.id}
              className="notice"
              onClick={() => open("Sync status")}
            >
              {d.entry.title} · {fmt(d.entry.amount)} · pending sync
            </button>
          ))}
        <div>
          <Rows entries={all} group={sort !== "Amount"} editable={expenses} />
        </div>
      </section>
    </>
  );
}
export function Detail({ entry, refund }: { entry: Entry; refund: boolean }) {
  const { trip, admin, me, user, demo, open, save, fmt, name, busy } =
    useTrip();
  const e = trip.entries.find((item) => item.id === entry.id) ?? entry;
  const successors = new Map(
    trip.entries
      .filter((item) => item.replaces)
      .map((item) => [item.replaces, item]),
  );
  let latest = successors.get(e.id);
  while (latest && successors.has(latest.id))
    latest = successors.get(latest.id);
  const [src, view] = useState(""),
    [id] = useState(uid);
  const to = owner(first(e.share)),
    receiver =
      demo ||
      me.id === to ||
      (admin && !trip.members.find((m) => m.id === to)?.user_id);
  const allowed = admin || user === e.author,
    expense = e.kind === "Expense",
    rest = refundable(e, trip.entries);
  if (refund)
    return (
      <form
        className="stack"
        onSubmit={async (ev) => {
          ev.preventDefault();
          try {
            const n = minor(
              String(new FormData(ev.currentTarget).get("amount")),
            );
            check(
              n > 0 && n <= rest.amount,
              "Enter a refund within the remaining amount.",
            );
            await save("post", {
              kind: "Refund",
              title: "Refund · " + e.title.slice(0, 135),
              amount: n,
              id,
              author: user,
              method: e.method,
              at: new Date().toISOString(),
              original: e.id,
              category: e.category,
              pay: split(n, rest.pay),
              share: split(n, rest.share),
              status: "confirmed",
            });
          } catch (err) {
            error(err);
          }
        }}
      >
        <p>
          Up to {fmt(rest.amount)}. This returns money proportionally to the
          original payers and reduces participants’ shares.
        </p>
        <Amount label="Amount refunded" name="amount" required />
        <Submit disabled={busy}>Confirm refund</Submit>
      </form>
    );
  return (
    <>
      <h2>
        {e.title} · {fmt(e.amount)}
      </h2>
      <p>
        {e.kind} · {e.status} · {e.method}
        <br />
        {new Date(e.at).toLocaleString()} · {e.category} {e.location}
      </p>
      {[e.pay, e.share].map((leg, i) => (
        <div key={i}>
          <h3>{i ? (expense ? "Shared by" : "To") : "From"}</h3>
          {Object.entries(leg).map(([k, v]) => (
            <div className="row mt-2" key={k}>
              {name(k)}
              <b>{fmt(v)}</b>
            </div>
          ))}
        </div>
      ))}
      <p>{e.note}</p>
      {latest ? (
        <Btn
          variant="outline"
          onClick={() => open("Details", { entry: latest })}
        >
          View latest version
        </Btn>
      ) : (
        expense &&
        e.replaces && <EditHistory entry={e} entries={trip.entries} />
      )}
      {e.proof &&
        (src ? (
          <a
            className="positive"
            href={src}
            download="attachment"
            target="_blank"
            rel="noreferrer"
          >
            Open or download attachment
          </a>
        ) : (
          <Btn
            variant="outline"
            onClick={() => attachment(e.proof!, demo).then(view).catch(error)}
          >
            View receipt / proof
          </Btn>
        ))}
      {!trip.completed && e.status === "pending" && (
        <>
          {receiver && (
            <Btn
              disabled={busy}
              onClick={() => save("confirm", { id: e.id }).catch(error)}
            >
              Confirm Receipt
            </Btn>
          )}
          {(allowed || receiver) && (
            <Btn
              variant="outline"
              onClick={() => {
                if (confirm("Reject this record?"))
                  save("reject", { id: e.id }).catch(error);
              }}
            >
              Reject
            </Btn>
          )}
        </>
      )}
      {!trip.completed && e.status === "confirmed" && allowed && (
        <>
          {canEdit(
            e,
            trip.completed,
            admin,
            user,
            rest.amount !== e.amount,
          ) && (
            <Btn onClick={() => open("Edit expense", { entry: e })}>
              Edit expense
            </Btn>
          )}
          {expense && rest.amount !== e.amount && (
            <p>Reverse linked refunds before editing this expense.</p>
          )}
          {expense && rest.amount > 0 && (
            <Btn
              variant="outline"
              onClick={() => open("Merchant refund", { entry: e })}
            >
              Record refund
            </Btn>
          )}
          {(admin || expense || e.kind === "Refund") && (
            <Btn
              variant="danger"
              onClick={() => {
                if (confirm("Reverse this record? Its history will be kept."))
                  save("reverse", { id: e.id }).catch(error);
              }}
            >
              Reverse transaction
            </Btn>
          )}
        </>
      )}
    </>
  );
}
