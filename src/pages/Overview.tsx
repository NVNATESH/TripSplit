import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  UserPlus,
  Settings,
  Wallet,
  ArrowRightLeft,
  Scale,
  ChevronRight,
} from "lucide-react";
import { useTrip } from "../app/context";
import {
  Btn,
  Amount,
  Submit,
  error,
  Avatar,
  Faces,
  dates,
  categories,
} from "../components/ui";
import { minor, ratio, owner, type Stats } from "../lib/finance";
import { type Member, today } from "../types/trip";
import { num, status } from "../features/trips/Trips";
import { Rows } from "../features/transactions/History";
import { Expected, FundCard } from "../features/contributions/Fund";
const Charts = lazy(() => import("../features/budgets/Charts"));
const metrics = (m: Stats) => ({
  Contributions: m.contributed,
  "Personal payments": m.personal,
  "Personal refunds": -m.refunded,
  "Fair share": -m.allocated,
  "Money sent": m.sent,
  "Money received": -m.received,
  Reimbursements: -m.reimbursed,
  "Contributions returned": -m.returned,
  "Fund payouts": -m.payout,
});
function Explain({ m }: { m: Stats }) {
  const { fmt } = useTrip();
  return (
    <details>
      <summary>How was this calculated?</summary>
      {Object.entries(metrics(m)).map(([k, n]) => (
        <div className="row mt-2" key={k}>
          {k}
          <b>
            {n > 0 ? "+" : ""}
            {fmt(n)}
          </b>
        </div>
      ))}
      <div className="row mt-3">
        <b>Net balance</b>
        <b>{fmt(m.net)}</b>
      </div>
    </details>
  );
}
function Net({ value }: { value: number }) {
  const { fmt } = useTrip();
  return (
    <b className={value < 0 ? "negative" : "positive"}>
      {value < 0
        ? "Owes " + fmt(-value)
        : value > 0
          ? "Receives " + fmt(value)
          : "Settled"}
    </b>
  );
}
export function MemberPanel({
  member,
  compact,
}: {
  member?: Member;
  compact?: boolean;
}) {
  const { trip: t, stats, fmt, open, admin, demo, me } = useTrip();
  if (member) {
    const m = stats.members[member.id];
    return (
      <>
        <div className="row">
          <Avatar m={member} />
          <h2>{member.name}</h2>
          <Net value={m.net} />
        </div>
        {Object.entries(metrics(m)).map(([k, n]) => (
          <div className="row" key={k}>
            {k}
            <b>{fmt(Math.abs(n))}</b>
          </div>
        ))}
        <Explain m={m} />
        {admin && !t.completed && (
          <Btn
            variant="outline"
            onClick={() => open("Manage member", { member })}
          >
            Manage member
          </Btn>
        )}
        <h3>Timeline</h3>
        <Rows
          entries={t.entries
            .filter((e) =>
              Object.keys({ ...e.pay, ...e.share }).some(
                (k) => owner(k) === member.id,
              ),
            )
            .sort((a, b) => b.at.localeCompare(a.at))}
        />
      </>
    );
  }
  return (
    <section className="card">
      <div className="row wrap">
        <h2>{compact ? "Member balances" : "Members"}</h2>
        {admin && !compact && !t.completed && (
          <div className="actions">
            <Btn onClick={() => open("Add member")}>Add member</Btn>
            {!demo && (
              <Btn variant="outline" onClick={() => open("Invite Members")}>
                Invite Members
              </Btn>
            )}
          </div>
        )}
      </div>
      {t.members.map((m) => (
        <button
          className="listRow"
          key={m.id}
          onClick={() => open("Member balance", { member: m })}
        >
          <Avatar m={m} />
          <span>
            <b>
              {m.name}
              {m.id === me.id ? " (you)" : ""}
            </b>
            <small className="block">
              {m.user_id === t.organizer
                ? "Organizer"
                : m.user_id
                  ? "Member"
                  : "Offline member"}
              {m.custodian ? " · Custodian" : ""}
            </small>
          </span>
          <span className="ml-auto">
            <Net value={stats.members[m.id].net} />
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
    </section>
  );
}
function Meter({
  label,
  limit,
  used,
}: {
  label: string;
  limit: number;
  used: number;
}) {
  const { fmt } = useTrip(),
    pct = ratio(used, limit);
  return (
    <div>
      <div className="row">
        <b>{label}</b>
        <small>
          {fmt(used)} / {fmt(limit)}
        </small>
      </div>
      <progress max={100} value={Math.max(0, pct)} aria-label={label} />
      <small className={pct >= 90 ? "negative" : ""}>
        {pct}% used ·{" "}
        {used > limit
          ? fmt(used - limit) + " over budget"
          : fmt(limit - used) + " left"}
        {pct >= 90 && pct <= 100 ? " · Near limit" : ""}
      </small>
    </div>
  );
}
export function Budget() {
  const { trip: t, stats: s, save, fmt, admin, busy } = useTrip();
  const days = Math.max(
    1,
    1 +
      (Date.parse(today() < t.end ? today() : t.end) - Date.parse(t.start)) /
        86400000,
  );
  return (
    <>
      <h1>Budget planner</h1>
      <section className="card stack">
        <p>
          Your budget is a spending plan. The shared fund tracks money held by
          the group.
        </p>
        <strong className="big">{fmt(s.spent)} spent</strong>
        <p>
          {fmt(ratio(s.spent, t.members.length, 1))} per person ·{" "}
          {fmt(ratio(s.spent, days, 1))} per trip day
        </p>
        {Object.entries(t.budgets)
          .filter(([, n]) => n)
          .map(([k, n]) => (
            <Meter
              key={k}
              label={k}
              limit={n}
              used={k === "Total" ? s.spent : s.categories[k] || 0}
            />
          ))}
      </section>
      {admin && !t.completed && (
        <form
          className="card stack"
          key={t.revision}
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const budgets = Object.fromEntries(
                [...new FormData(e.currentTarget)].map(([k, v]) => [
                  k,
                  minor(String(v) || "0"),
                ]),
              );
              save("budget", { budgets }).catch(error);
            } catch (err) {
              error(err);
            }
          }}
        >
          <h2>Edit budget</h2>
          <Amount
            label={"Total · " + t.currency}
            name="Total"
            defaultValue={num(t.budgets.Total)}
          />
          <details>
            <summary>Category budgets</summary>
            <div className="two mt-3">
              {categories.map((k) => (
                <Amount
                  label={k}
                  name={k}
                  key={k}
                  defaultValue={num(t.budgets[k])}
                />
              ))}
            </div>
          </details>
          <Submit disabled={busy}>Save budget</Submit>
        </form>
      )}
      <Suspense>
        <Charts />
      </Suspense>
    </>
  );
}
export function Overview() {
  const {
      trip: t,
      stats: s,
      fmt,
      me,
      base,
      name,
      open,
      demo,
      admin,
    } = useTrip(),
    mine = s.members[me.id],
    url = base + "/" + t.id + "/";
  return (
    <>
      <div className="row wrap">
        <div>
          <div className="actions">
            <h1>{t.name}</h1>
            <span className="status">{status(t)}</span>
          </div>
          <p>
            {t.destination} · {dates(t)}
          </p>
        </div>
        <div className="actions">
          <Faces trip={t} />
          {admin && !t.completed && (
            <Btn
              size="sm"
              variant="outline"
              onClick={() => open(demo ? "Add member" : "Invite Members")}
            >
              <UserPlus />
              {demo ? "Add member" : "Invite Members"}
            </Btn>
          )}
          <Btn asChild size="icon" variant="outline">
            <Link aria-label="Trip settings" to={url + "settings"}>
              <Settings />
            </Link>
          </Btn>
        </div>
      </div>
      <div className="actions quick">
        {!t.completed && (
          <>
            <Btn onClick={() => open("Add Expense")}>
              <Plus />
              Add Expense
            </Btn>
            <Btn variant="outline" onClick={() => open("Add Contribution")}>
              <Wallet />
              Add Contribution
            </Btn>
            <Btn variant="outline" onClick={() => open("Record Transfer")}>
              <ArrowRightLeft />
              Record Money
            </Btn>
          </>
        )}
        <Btn variant="outline" asChild>
          <Link to={url + "balances"}>
            <Scale />
            View Balances
          </Link>
        </Btn>
      </div>
      <div className="two">
        <FundCard />
        <article className="card stack">
          <div className="row">
            <h3>
              {mine.net < 0
                ? "You owe"
                : mine.net > 0
                  ? "You’ll receive"
                  : "You’re settled"}
            </h3>
            <Btn size="sm" asChild>
              <Link to={url + "balances"}>Settle Up</Link>
            </Btn>
          </div>
          <strong className={"big " + (mine.net < 0 ? "negative" : "positive")}>
            {fmt(Math.abs(mine.net))}
          </strong>
          <div className="actions spread">
            {[
              ["Your contribution", mine.contributed],
              ["Personal payments", mine.personal],
              ["Your fair share", mine.allocated],
            ].map(([k, v]) => (
              <span key={k}>
                <small>{k}</small>
                <b className="block">{fmt(Number(v))}</b>
              </span>
            ))}
          </div>
          <Explain m={mine} />
        </article>
      </div>
      <section className="card two">
        <div>
          <h3>Total trip expenses</h3>
          <strong className="big">{fmt(s.spent)}</strong>
        </div>
        <Link to={url + "budget"}>
          {t.budgets.Total ? (
            <Meter label="Trip budget" used={s.spent} limit={t.budgets.Total} />
          ) : (
            <b>Set a spending plan →</b>
          )}
        </Link>
      </section>
      <div className="two">
        <section className="card">
          <div className="row">
            <h2>Recent expenses</h2>
            <Link className="positive" to={url + "expenses"}>
              View all
            </Link>
          </div>
          <Rows
            entries={t.entries
              .filter((e) => e.kind === "Expense" && e.status === "confirmed")
              .sort((a, b) => b.at.localeCompare(a.at))
              .slice(0, 4)}
          />
        </section>
        <MemberPanel compact />
      </div>
      <div className="two">
        <Expected />
        <section className="card stack">
          <h3>Suggested settlements</h3>
          {s.plan.slice(0, 4).map((p) => (
            <div key={p.from + p.to} className="row">
              {name(p.from)} → {name(p.to)}
              <b>{fmt(p.amount)}</b>
            </div>
          ))}
          <Link className="positive" to={url + "balances"}>
            {s.plan.length ? "Review payments →" : "Everyone is settled"}
          </Link>
        </section>
      </div>
      <Suspense fallback={<div className="skeleton" />}>
        <Charts />
      </Suspense>
    </>
  );
}
