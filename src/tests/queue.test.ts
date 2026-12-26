import "fake-indexeddb/auto";
import { it, expect, vi } from "vitest";
import { sample } from "../features/trips/demo";
import { pending, flush, queue } from "../services/api";
it("isolates drafts, retains rejected events and replays the same ID on retry", async () => {
  const draft = { user: "first", trip: "trip", entry: sample().entries[3] };
  await queue(draft);
  await queue(draft);
  expect(await pending("first")).toHaveLength(1);
  expect(await pending("second")).toEqual([]);
  const send = vi
    .fn()
    .mockRejectedValueOnce(Error("Network lost"))
    .mockResolvedValue("trip");
  await flush("first", send);
  expect((await pending("first"))[0].failure).toBe("Network lost");
  await flush("first", send);
  expect(await pending("first")).toEqual([]);
  expect(send.mock.calls[0]).toEqual(send.mock.calls[1]);
});
