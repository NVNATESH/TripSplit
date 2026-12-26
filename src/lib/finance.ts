export type Amounts = Record<string, number>;
export const kinds = [
  "Expense",
  "Contribution",
  "Advance",
  "Loan",
  "Repayment",
  "Settlement",
  "Reimbursement",
  "Fund transfer",
  "Contribution refund",
  "Fund payout",
  "Refund",
] as const;
export type Kind = (typeof kinds)[number];
export interface Entry {
  id: string;
  created_at?: string;
  kind: Kind;
  at: string;
  title: string;
  amount: number;
  pay: Amounts;
  share: Amounts;
  status: "confirmed" | "pending" | "rejected" | "reversed";
  author?: string;
  category?: string;
  method?: string;
  note?: string;
  location?: string;
  proof?: string;
  original?: string;
  replaces?: string;
}
export function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}
export const isFund = (id: string) => id.startsWith("@");
export const owner = (id: string) => (isFund(id) ? id.slice(1) : id);
export const first = (a: Amounts) => Object.keys(a)[0];
export const sum = (a: Amounts) => Object.values(a).reduce((x, y) => x + y, 0);
export const minor = (v: string) => {
  const m = /^(\d{1,10})(?:\.(\d{0,2}))?$/.exec(v.trim());
  check(m, "Enter a positive amount with up to two decimal places.");
  return Number(m[1] + (m[2] ?? "").padEnd(2, "0"));
};
export function money(n: number, currency = "INR") {
  const abs = BigInt(Math.abs(n));
  const symbol: Record<string, string> = {
    INR: "₹",
    USD: "$",
    EUR: "€",
    GBP: "£",
    AUD: "A$",
    SGD: "S$",
    AED: "AED ",
  };
  return (
    (n < 0 ? "−" : "") +
    (symbol[currency] ?? currency + " ") +
    (abs / 100n).toLocaleString(currency === "INR" ? "en-IN" : "en-US") +
    (abs % 100n ? "." + String(abs % 100n).padStart(2, "0") : "")
  );
}
export const ratio = (a: number, b: number, scale = 100) =>
  b ? Number((BigInt(a) * BigInt(scale)) / BigInt(b)) : 0;
export function split(n: number, weights: Amounts, mode = "Weighted") {
  const keys = Object.keys(weights).sort();
  check(
    keys.length &&
      keys.every((k) => Number.isSafeInteger(weights[k]) && weights[k] >= 0),
    "Choose participants and valid shares.",
  );
  const total = sum(weights);
  check(Number.isSafeInteger(total) && total > 0, "Enter the shares.");
  if (mode === "Exact") {
    check(total === n, "Shares must add up to the total.");
    return weights;
  }
  if (mode === "Percentage")
    check(total === 10000, "Percentages must total 100%.");
  const parts = keys.map((k) => {
    const product = BigInt(n) * BigInt(weights[k]);
    return {
      k,
      base: Number(product / BigInt(total)),
      rem: product % BigInt(total),
    };
  });
  parts.sort((a, b) => Number(b.rem - a.rem));
  const spare = n - parts.reduce((s, p) => s + p.base, 0);
  return Object.fromEntries(
    parts.map(({ k, base }, i) => [k, base + Number(i < spare)]),
  ) as Amounts;
}
// Older entries store the final amounts, so recognize equal splits using the
// same deterministic rounding as the original payment.
export function usesEqualShares(entry: Entry) {
  const ids = Object.keys(entry.share);
  const equal = split(
    entry.amount,
    Object.fromEntries(ids.map((id) => [id, 1])),
  );
  return ids.every((id) => equal[id] === entry.share[id]);
}

export function refundable(e: Entry, entries: Entry[]) {
  const pay = { ...e.pay },
    share = { ...e.share };
  for (const r of entries)
    if (r.original === e.id && r.status === "confirmed") {
      for (const k in r.pay) pay[k] -= r.pay[k];
      for (const k in r.share) share[k] -= r.share[k];
    }
  return { pay, share, amount: sum(pay) };
}
export const blank = () => ({
  contributed: 0,
  personal: 0,
  allocated: 0,
  sent: 0,
  received: 0,
  reimbursed: 0,
  returned: 0,
  payout: 0,
  refunded: 0,
  net: 0,
});
export type Stats = ReturnType<typeof blank>;
export function calculate(ids: string[], entries: Entry[]) {
  const members: Record<string, Stats> = Object.fromEntries(
    ids.map((id) => [id, blank()]),
  );
  const funds: Amounts = Object.fromEntries(ids.map((id) => ["@" + id, 0]));
  let spent = 0,
    fundSpent = 0,
    contributions = 0,
    volume = 0;
  const categories: Amounts = {},
    days: Amounts = {};
  const seen = new Set<string>();
  const confirmed = entries.filter((e) => e.status === "confirmed");
  for (const e of entries) {
    check(!seen.has(e.id), "Duplicate transaction.");
    seen.add(e.id);
    check(
      kinds.includes(e.kind) &&
        Number.isSafeInteger(e.amount) &&
        e.amount > 0 &&
        e.amount <= 999999999999,
      "Enter a valid amount greater than zero.",
    );
    for (const leg of [e.pay, e.share]) {
      check(
        sum(leg) === e.amount,
        "Payments and shares must match the amount.",
      );
      for (const [k, v] of Object.entries(leg))
        check(
          Object.hasOwn(members, owner(k)) && Number.isSafeInteger(v) && v >= 0,
          "Invalid member or amount.",
        );
    }
    const { pay, share, kind, amount } = e,
      from = first(pay),
      to = first(share);
    const expense = kind === "Expense" || kind === "Refund";
    if (expense) {
      check(
        !Object.keys(share).some(isFund),
        "Choose people to split the expense.",
      );
      if (kind === "Refund" && e.status === "confirmed") {
        const original = confirmed.find(
          (v) => v.id === e.original && v.kind === "Expense",
        );
        check(
          original && original.category === e.category,
          "Missing original expense.",
        );
        const rest = refundable(original, confirmed);
        check(
          Object.values({ ...rest.pay })
            .concat(Object.values(rest.share))
            .every((v) => v >= 0),
          "Refund exceeds original allocation.",
        );
      }
    } else {
      check(
        Object.keys(pay).length === 1 &&
          Object.keys(share).length === 1 &&
          from !== to,
        "Choose different accounts.",
      );
      check(
        isFund(from) ===
          [
            "Fund transfer",
            "Fund payout",
            "Contribution refund",
            "Reimbursement",
          ].includes(kind) &&
          isFund(to) === ["Contribution", "Fund transfer"].includes(kind),
        "Incorrect account type.",
      );
    }
    if (e.status !== "confirmed") continue;
    volume += amount;
    check(Number.isSafeInteger(volume), "Trip volume limit reached.");
    if (expense) {
      const sign = kind === "Refund" ? -1 : 1;
      spent += sign * amount;
      const cat = e.category || "Miscellaneous",
        day = e.at.slice(0, 10);
      categories[cat] = (categories[cat] || 0) + sign * amount;
      days[day] = (days[day] || 0) + sign * amount;
      for (const [k, v] of Object.entries(pay)) {
        if (isFund(k)) {
          funds[k] -= sign * v;
          fundSpent += sign * v;
        } else if (sign === 1) members[k].personal += v;
        else members[k].refunded += v;
      }
      for (const k in share) members[k].allocated += sign * share[k];
    } else {
      if (isFund(from)) funds[from] -= amount;
      else if (kind === "Contribution") {
        members[from].contributed += amount;
        contributions += amount;
      } else members[from].sent += amount;
      if (isFund(to)) funds[to] += amount;
      else if (kind === "Contribution refund") members[to].returned += amount;
      else if (kind === "Reimbursement") members[to].reimbursed += amount;
      else if (kind === "Fund payout") members[to].payout += amount;
      else members[to].received += amount;
    }
  }
  check(
    Object.values(funds).every((n) => n >= 0),
    "Insufficient money with this fund custodian.",
  );
  for (const m of Object.values(members)) {
    check(m.returned <= m.contributed, "Return exceeds contributions.");
    m.net =
      m.contributed +
      m.personal -
      m.refunded -
      m.allocated +
      m.sent -
      m.received -
      m.reimbursed -
      m.returned -
      m.payout;
  }
  const fund = sum(funds);
  check(
    Object.values(members).reduce((s, m) => s + m.net, 0) === fund,
    "Unbalanced ledger.",
  );
  const creditors = ids
    .filter((i) => members[i].net > 0)
    .sort((a, b) => members[b].net - members[a].net)
    .map((id) => ({ id, left: members[id].net }));
  const plan: { from: string; to: string; amount: number }[] = [];
  for (const [from, value] of [
    ...Object.entries(funds),
    ...ids.map((i) => [i, -members[i].net] as const),
  ]) {
    let debt = value;
    while (debt > 0) {
      const c = creditors[0],
        amount = Math.min(c.left, debt);
      plan.push({ from, to: c.id, amount });
      c.left -= amount;
      debt -= amount;
      if (!c.left) creditors.shift();
    }
  }
  return {
    members,
    funds,
    fund,
    spent,
    fundSpent,
    contributions,
    categories,
    days,
    plan,
  };
}
export function validateChange(
  ids: string[],
  entries: Entry[],
  newEntry: Entry,
) {
  if (newEntry.replaces) {
    const current = entries.find((e) => e.id === newEntry.replaces);
    check(
      newEntry.kind === "Expense" &&
        current?.kind === "Expense" &&
        current.status === "confirmed",
      "This expense has changed. Reopen the latest version before editing.",
    );
    check(
      refundable(current, entries).amount === current.amount,
      "Reverse the linked refund before editing this expense.",
    );
  }
  const all = newEntry.replaces
    ? entries.map((e) =>
        e.id === newEntry.replaces ? { ...e, status: "reversed" as const } : e,
      )
    : entries;
  if (["Settlement", "Fund payout"].includes(newEntry.kind)) {
    const before = calculate(ids, all);
    const a = first(newEntry.pay),
      b = first(newEntry.share);
    check(
      newEntry.amount <=
        Math.min(
          isFund(a) ? before.funds[a] : -before.members[a].net,
          before.members[b].net,
        ),
      "Payment exceeds an outstanding balance.",
    );
  }
  calculate(ids, [...all, { ...newEntry, status: "confirmed" }]);
  return [...all, newEntry];
}
