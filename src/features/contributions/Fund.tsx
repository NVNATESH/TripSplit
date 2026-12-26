import { useTrip } from "../../app/context";
import { Btn } from "../../components/ui";
import { isFund, ratio } from "../../lib/finance";
import { Rows } from "../transactions/History";
export function FundCard() {
  const { stats: s, name, fmt, trip } = useTrip();
  return (
    <article className="card green stack">
      <h3>Shared fund remaining</h3>
      <strong className="big">{fmt(s.fund)}</strong>
      <div className="row">
        <span>
          Contributed
          <br />
          <b>{fmt(s.contributions)}</b>
        </span>
        <span>
          Spent from fund
          <br />
          <b>{fmt(s.fundSpent)}</b>
        </span>
      </div>
      <progress
        aria-label="Fund used"
        max={100}
        value={ratio(s.fundSpent, s.contributions)}
      />
      <small>
        {ratio(s.fundSpent, s.contributions)}% spent ·{" "}
        {trip.members
          .filter((m) => m.custodian || s.funds["@" + m.id])
          .map((m) => name(m.id) + " holds " + fmt(s.funds["@" + m.id]))
          .join(" · ")}
      </small>
      <small>Members hold the money. TripSplit only records it.</small>
    </article>
  );
}
export function Expected() {
  const { trip, stats, fmt } = useTrip();
  return (
    <section className="card">
      <h3>Pending contributions</h3>
      {trip.members.map((m) => {
        const s = stats.members[m.id],
          n = m.expected - s.contributed + s.returned;
        return (
          <div key={m.id} className="row mt-3">
            {m.name}
            <b>{n > 0 ? fmt(n) : "Up to date"}</b>
          </div>
        );
      })}
    </section>
  );
}
export default function Fund() {
  const { trip, open } = useTrip();
  return (
    <>
      <div className="row wrap">
        <h1>Shared Fund</h1>
        {!trip.completed && (
          <div className="actions">
            <Btn onClick={() => open("Add Contribution")}>Add Contribution</Btn>
            <Btn variant="outline" onClick={() => open("Record Transfer")}>
              Record Transfer
            </Btn>
          </div>
        )}
      </div>
      <div className="two">
        <FundCard />
        <Expected />
      </div>
      <section className="card">
        <h2>Fund ledger</h2>
        <Rows
          entries={trip.entries
            .filter((e) => Object.keys({ ...e.pay, ...e.share }).some(isFund))
            .reverse()}
        />
      </section>
    </>
  );
}
