import { expect, it } from "vitest";
import {
  calculate,
  minor,
  split,
  validateChange,
  type Entry,
} from "../lib/finance";
import { sample } from "../features/trips/demo";
const ids = ["A", "B", "C", "D"],
  { entries } = sample();
const expense = entries[3];
it("settles the mandatory four-person trip exactly", () => {
  let list = entries;
  const start = calculate(ids, list);
  expect([start.spent, start.fund, start.contributions]).toEqual([
    360000, 60000, 300000,
  ]);
  expect(Object.values(start.members).map((m) => [m.allocated, m.net])).toEqual(
    [
      [90000, 140000],
      [90000, 50000],
      [90000, -40000],
      [90000, -90000],
    ],
  );
  expect(start.plan.map((p) => [p.from, p.to, p.amount])).toEqual([
    ["@A", "A", 60000],
    ["C", "A", 40000],
    ["D", "A", 40000],
    ["D", "B", 50000],
  ]);
  for (const { from, to, amount } of start.plan) {
    const e: Entry = {
      id: from + to,
      title: "Payment",
      kind: from === "@A" ? "Fund payout" : "Settlement",
      at: expense.at,
      pay: { [from]: amount },
      share: { [to]: amount },
      amount,
      status: "pending",
    };
    expect(calculate(ids, validateChange(ids, list, e))).toEqual(
      calculate(ids, list),
    );
    list = validateChange(ids, list, { ...e, status: "confirmed" });
  }
  expect(calculate(ids, list)).toMatchObject({
    plan: [],
    fund: 0,
    spent: 360000,
  });
  expect(
    Object.values(calculate(ids, list).members).every((m) => m.net === 0),
  ).toBe(true);
});
it("handles individual allocation, mixed payers and full refund", () => {
  const e = {
    ...expense,
    id: "x",
    amount: 300,
    pay: { B: 90, "@A": 210 },
    share: { D: 300 },
  };
  const a = validateChange(ids, entries, e);
  expect(calculate(ids, a).members.D.net).toBe(-90300);
  expect(
    calculate(
      ids,
      validateChange(ids, a, { ...e, id: "y", kind: "Refund", original: "x" }),
    ),
  ).toMatchObject({
    spent: 360000,
    fund: 60000,
    members: { B: { net: 50000 }, D: { net: -90000 } },
  });
});
it("rejects duplicates, overdrafts and malformed amounts", () => {
  expect(() => calculate(ids, [...entries, expense])).toThrow();
  expect(() => calculate(ids, [...entries, { ...expense, id: "x" }])).toThrow();
  expect(() => minor("12.333")).toThrow();
  expect(() => split(99, { A: 98 }, "Exact")).toThrow();
});
it("distributes paise deterministically and handles percentage and weights", () => {
  expect(split(minor("1.01"), { B: 1, C: 1, A: 1 })).toEqual({
    A: 34,
    B: 34,
    C: 33,
  });
  expect(split(250, { A: 3000, B: 7000 }, "Percentage")).toEqual({
    A: 75,
    B: 175,
  });
  expect(split(100, { A: 1, B: 2 })).toEqual({ A: 33, B: 67 });
});
it("recalculates partial settlements and custodian transfers", () => {
  const p: Entry = {
    ...expense,
    kind: "Settlement",
    id: "s",
    pay: { C: 100 },
    share: { A: 100 },
    amount: 100,
  };
  const list = validateChange(ids, entries, p);
  expect(calculate(ids, list).members.C.net).toBe(-39900);
  expect(
    calculate(
      ids,
      validateChange(ids, list, {
        ...p,
        kind: "Fund transfer",
        pay: { "@A": 100 },
        share: { "@B": 100 },
        id: "f",
      }),
    ),
  ).toMatchObject({ fund: 60000, spent: 360000 });
});
