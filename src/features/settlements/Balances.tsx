import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight } from "lucide-react";
import { type Plan, useTrip } from "../../app/context";
import {
  Amount,
  Btn,
  Field,
  Pick,
  Submit,
  error,
  copy,
  Empty,
} from "../../components/ui";
import {
  minor,
  check,
  isFund,
  kinds,
  owner,
  type Entry,
  type Kind,
} from "../../lib/finance";
import { uid } from "../../types/trip";
import { methods, localTime } from "../expenses/Expense";
import { num } from "../trips/Trips";
import { upload } from "../../services/api";
import { MemberPanel } from "../../pages/Overview";
import { Rows } from "../transactions/History";
export function Balances() {
  const { stats, trip, fmt, name, open } = useTrip();
  const payments = trip.entries
    .filter((e) => ["Settlement", "Fund payout"].includes(e.kind))
    .reverse();
  return (
    <>
      <div className="row wrap">
        <h1>Balances</h1>
        {!trip.completed && (
          <Btn onClick={() => open("Record Settlement")}>Record Settlement</Btn>
        )}
      </div>
      <MemberPanel compact />
      <h2>Suggested settlements</h2>
      <p>
        Only confirmed payments change balances. Check pending payments before
        sending money.
      </p>
      {payments.some((e) => e.status === "pending") && (
        <section className="card">
          <h3>Awaiting receipt</h3>
          <Rows entries={payments.filter((e) => e.status === "pending")} />
        </section>
      )}
      {!stats.plan.length && <Empty>Everyone is settled up.</Empty>}
      {stats.plan.map((plan) => (
        <article className="card stack" key={plan.from + plan.to}>
          <div className="row wrap">
            <h3>
              {name(plan.from)} <ArrowRight className="inline" size={17} />{" "}
              {name(plan.to)}
            </h3>
            <h2>{fmt(plan.amount)}</h2>
          </div>
          <div className="actions">
            <Btn size="sm" onClick={() => open("Record Settlement", { plan })}>
              Record Payment
            </Btn>
            {trip.currency === "INR" && (
              <Btn
                size="sm"
                variant="outline"
                onClick={() => open("Pay via UPI", { plan })}
              >
                Pay via UPI
              </Btn>
            )}
            <details>
              <summary>View Details</summary>
              <p>
                {isFund(plan.from)
                  ? "Available from the fund: " + fmt(stats.funds[plan.from])
                  : name(plan.from) +
                    " owes " +
                    fmt(-stats.members[plan.from].net)}{" "}
                · {name(plan.to)} is owed {fmt(stats.members[plan.to].net)}.
                This recommendation is pending payment.
              </p>
            </details>
          </div>
        </article>
      ))}
      {payments.length > 0 && (
        <article className="card">
          <h2>Settlement history</h2>
          <Rows entries={payments} />
        </article>
      )}
    </>
  );
}
export function Payment({ type, plan }: { type: string; plan?: Plan }) {
  const {
    trip: t,
    me,
    user,
    admin,
    demo,
    save,
    name,
    busy,
    fmt,
    open,
  } = useTrip();
  const ids = t.members.map((m) => m.id),
    fund = t.members.filter((m) => m.custodian).map((m) => "@" + m.id);
  const [kind, set] = useState<Kind>(
    type === "Add Contribution"
      ? "Contribution"
      : plan && isFund(plan.from)
        ? "Fund payout"
        : plan || type === "Record Settlement"
          ? "Settlement"
          : "Advance",
  );
  const [id] = useState(uid),
    [when] = useState(() => localTime());
  const [file, attach] = useState<File>(),
    [amount, change] = useState(num(plan?.amount || 0));
  const fromFund = [
      "Reimbursement",
      "Fund transfer",
      "Contribution refund",
      "Fund payout",
    ].includes(kind),
    toFund = ["Contribution", "Fund transfer"].includes(kind);
  const [from, sender] = useState(plan?.from || me.id),
    [to, receiver] = useState(
      plan?.to || (toFund ? fund[0] : ids.find((k) => k !== me.id)) || "",
    );
  const recipient = t.members.find((m) => m.id === owner(to)),
    canConfirm =
      recipient?.user_id === user || (!recipient?.user_id && admin) || demo;
  const [upi, edit] = useState(demo ? "" : recipient?.upi || "");
  const options = (list: string[]) =>
    list.map((i) => [i, name(i)] as [string, string]);
  if (type === "Pay via UPI") {
    const valid = /^[a-zA-Z0-9._-]{2,100}@[A-Za-z0-9.-]{2,60}$/.test(upi);
    const link =
      "upi://pay?pa=" +
      encodeURIComponent(upi) +
      "&pn=" +
      encodeURIComponent(name(to)) +
      "&am=" +
      num(plan!.amount) +
      "&cu=INR";
    return (
      <>
        <p>
          Pay {name(to)} {fmt(plan!.amount)}. Verify the recipient in your UPI
          app. Never share a PIN or OTP.
        </p>
        {demo ? (
          <p>Real payment links are disabled for practice trips.</p>
        ) : (
          <>
            <Field
              label="Recipient UPI ID"
              value={upi}
              onChange={(e) => edit(e.target.value)}
            />
            {valid && (
              <>
                <QRCodeSVG
                  value={link}
                  marginSize={4}
                  size={210}
                  className="mx-auto"
                />
                <Btn asChild>
                  <a href={link}>Open UPI app</a>
                </Btn>
                <Btn
                  variant="outline"
                  onClick={() =>
                    copy(name(to) + " · " + upi + " · " + fmt(plan!.amount))
                  }
                >
                  Copy payment details
                </Btn>
              </>
            )}
          </>
        )}
        <p>Opening a payment app does not record or confirm a payment.</p>
        <Btn onClick={() => open("Record Settlement", { plan })}>
          Record Payment
        </Btn>
      </>
    );
  }
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        try {
          check(
            from && to && from !== to,
            "Choose different sender and recipient accounts.",
          );
          const n = minor(amount);
          const item: Entry = {
            id,
            author: user,
            title: kind,
            kind,
            amount: n,
            pay: { [from]: n },
            share: { [to]: n },
            at: new Date(String(f.get("date"))).toISOString(),
            method: String(f.get("method")),
            note: String(f.get("note")),
            proof: await upload(file, t.id, demo, true),
            status: canConfirm && f.has("received") ? "confirmed" : "pending",
          };
          await save("post", item);
        } catch (err) {
          error(err);
        }
      }}
    >
      {!plan && (
        <Pick
          label="Type"
          value={kind}
          items={kinds.filter((k) => !["Expense", "Refund"].includes(k))}
          onChange={(e) => {
            const v = e.target.value as Kind;
            set(v);
            const a = [
              "Fund transfer",
              "Reimbursement",
              "Fund payout",
              "Contribution refund",
            ].includes(v)
              ? fund[0]
              : me.id;
            sender(a || "");
            receiver(
              (["Contribution", "Fund transfer"].includes(v) ? fund : ids).find(
                (k) => k !== a,
              ) || "",
            );
          }}
        />
      )}
      <div className="two">
        <Pick
          label="From"
          value={from}
          items={options(fromFund ? fund : ids)}
          onChange={(e) => {
            sender(e.target.value);
            if (e.target.value === to)
              receiver(
                (toFund ? fund : ids).find((k) => k !== e.target.value) || "",
              );
          }}
          disabled={!!plan}
        />
        <Pick
          label="To"
          value={to}
          items={options((toFund ? fund : ids).filter((k) => k !== from))}
          onChange={(e) => receiver(e.target.value)}
          disabled={!!plan}
        />
      </div>
      {(!from || !to) && (
        <p>Choose another member or assign a custodian in Members.</p>
      )}
      <Amount
        label={"Amount · " + t.currency}
        required
        value={amount}
        onChange={(e) => change(e.target.value)}
      />
      <Pick name="method" label="Payment method" items={methods} />
      <details>
        <summary>Date, notes & proof</summary>
        <div className="stack mt-3">
          <Field
            type="datetime-local"
            label="Date and time"
            name="date"
            defaultValue={when}
            required
          />
          <Field name="note" label="Notes" />
          <Field
            label="Payment proof"
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            onChange={(e) => attach(e.target.files?.[0])}
          />
        </div>
      </details>
      {canConfirm ? (
        <label>
          <input key={to} type="checkbox" name="received" /> I confirm receipt{" "}
          {demo
            ? "(demo)"
            : !recipient?.user_id
              ? "for this offline member"
              : ""}
        </label>
      ) : (
        <p>{recipient?.name} must confirm receipt before this counts.</p>
      )}
      <Submit disabled={busy || !from || !to || from === to}>
        Record {kind}
      </Submit>
    </form>
  );
}
