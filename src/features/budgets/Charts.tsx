import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Tooltip,
  XAxis,
  CartesianGrid,
} from "recharts";
import { useTrip } from "../../app/context";
import { ratio } from "../../lib/finance";
export default function Charts() {
  const { stats, fmt } = useTrip();
  const data = Object.keys(stats.days)
    .sort()
    .map((day) => ({ day: day.slice(5), value: stats.days[day] }));
  if (!data.length) return null;
  return (
    <div className="two">
      <section className="card stack">
        <h3>Spending by category</h3>
        {Object.entries(stats.categories).map(([cat, v]) => (
          <div key={cat}>
            <div className="row">
              {cat}
              <b>{fmt(v)}</b>
            </div>
            <progress
              aria-label={cat}
              max={100}
              value={ratio(v, stats.spent)}
            />
          </div>
        ))}
      </section>
      <section className="card stack">
        <h3>Daily spending</h3>
        <ResponsiveContainer width="100%" height={205}>
          <BarChart data={data}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="day"
              tick={{ fill: "var(--muted)", fontSize: 12 }}
            />
            <Tooltip
              contentStyle={{ background: "var(--card)" }}
              formatter={(v) => [fmt(Number(v)), "Spent"]}
            />
            <Bar
              isAnimationActive={false}
              dataKey="value"
              fill="#049a70"
              maxBarSize={46}
              radius={[7, 7, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </section>
    </div>
  );
}
