import { useTrip } from "../../app/context";
import { Btn, dates, copy } from "../../components/ui";
import { ratio, type Amounts } from "../../lib/finance";
export default function Report() {
  const { trip, stats: s, fmt, name } = useTrip();
  const leg = (a: Amounts) =>
    Object.entries(a)
      .map(([k, n]) => name(k) + " " + fmt(n))
      .join(", ");
  const summary = [
    "TripSplit — " + trip.name,
    trip.destination + " · " + dates(trip),
    "Total expenses " + fmt(s.spent),
    trip.members.length +
      " members · " +
      fmt(ratio(s.spent, trip.members.length, 1)) +
      " average",
    "Fund remaining " + fmt(s.fund),
    s.plan.length ? "Pending settlements" : "All settled",
    ...s.plan.map(
      (p) => name(p.from) + " pays " + name(p.to) + " " + fmt(p.amount),
    ),
  ].join("\n");
  const rows = [
    ...summary.split("\n").map((v) => [v]),
    [],
    ["Category", "Spent"],
    ...Object.entries(s.categories).map(([k, v]) => [k, fmt(v)]),
    [],
    ["Member", "Contributed", "Personal", "Fair share", "Net"],
    ...trip.members.map((m) => {
      const v = s.members[m.id];
      return [
        m.name,
        ...[v.contributed, v.personal, v.allocated, v.net].map(fmt),
      ];
    }),
    [],
    ["Time", "Type", "Title", "Paid by", "Shared by / to", "Amount", "Status"],
    ...trip.entries.map((e) => [
      new Date(e.at).toLocaleString(),
      e.kind,
      e.title,
      leg(e.pay),
      leg(e.share),
      fmt(e.amount),
      e.status,
    ]),
  ];
  function download() {
    const csv = rows
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              (/^[\s=+@-]/.test(v) ? "'" : "") +
              v.replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "TripSplit.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  return (
    <>
      <h1>Trip report</h1>
      <div className="actions">
        <Btn onClick={() => window.print()}>Print / Save PDF</Btn>
        <Btn variant="outline" onClick={download}>
          CSV for Excel
        </Btn>
        <Btn variant="outline" onClick={() => copy(summary)}>
          Copy WhatsApp summary
        </Btn>
      </div>
      <article className="card report">
        {rows.map((row, i) => (
          <div key={i}>
            {row.map((v, j) => (
              <span key={j}>{v}</span>
            ))}
          </div>
        ))}
      </article>
    </>
  );
}
