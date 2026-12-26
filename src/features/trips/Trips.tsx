import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Archive, Copy, ArrowRight, LogOut } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTrip } from "../../app/context";
import {
  Btn,
  Field,
  Amount,
  Pick,
  Submit,
  Faces,
  dates,
  Avatar,
  copy,
  error,
  Empty,
} from "../../components/ui";
import { calculate, money, minor, check } from "../../lib/finance";
import { today, uid, type Trip, type Member } from "../../types/trip";
import { signOut, upload } from "../../services/api";
export const status = (t: Trip) =>
  t.completed ? "Completed" : t.start > today() ? "Upcoming" : "Ongoing";
const num = (n: number) =>
  n
    ? String(BigInt(n) / 100n) +
      (n % 100 ? "." + String(n % 100).padStart(2, "0") : "")
    : "";
export { num };
export function Trips() {
  const { trips, open, base, demo, user, save } = useTrip();
  const [search, filter] = useState(""),
    [group, choose] = useState("All");
  const visible = trips.filter(
    (t) =>
      (group === "Archived" ? t.archived : !t.archived) &&
      (t.name + t.destination).toLowerCase().includes(search.toLowerCase()),
  );

  if (!trips.length)
    return (
      <div className="card stack onboarding">
        <h1>Let’s plan your next adventure!</h1>
        <Btn onClick={() => open("Create Trip")}>Create a New Trip</Btn>
        <Btn variant="outline" onClick={() => open("Join trip")}>
          Join an Existing Trip
        </Btn>
        <Link to="/demo/demo">Try a Demo Trip</Link>
      </div>
    );
  return (
    <>
      <div className="row wrap">
        <h1>My Trips</h1>
        <div className="actions">
          {!demo && (
            <Btn variant="outline" onClick={() => open("Join trip")}>
              Join trip
            </Btn>
          )}
          <Btn onClick={() => open("Create Trip")}>
            <Plus />
            Create Trip
          </Btn>
        </div>
      </div>
      <div className="two">
        <Field
          label="Search trips"
          placeholder="Name or destination"
          onChange={(e) => filter(e.target.value)}
        />
        <Pick
          label="Show"
          items={["All", "Ongoing", "Upcoming", "Completed", "Archived"]}
          onChange={(e) => choose(e.target.value)}
        />
      </div>
      {["Ongoing", "Upcoming", "Completed"].map((s) => {
        const list = visible.filter(
          (t) => status(t) === s && ["All", "Archived", s].includes(group),
        );
        return list.length ? (
          <section className="stack" key={s}>
            <h2>{s} Trips</h2>
            <div className="two">
              {list.map((t) => {
                const data = calculate(
                    t.members.map((m) => m.id),
                    t.entries,
                  ),
                  fmt = (n: number) => money(n, t.currency);
                return (
                  <article className="card stack" key={t.id}>
                    <img
                      className="cover"
                      src={t.cover || "/alps.webp"}
                      alt=""
                      loading="lazy"
                    />
                    <div className="row">
                      <h2>{t.name}</h2>
                      <Faces trip={t} />
                    </div>
                    <p>
                      {t.destination} · {dates(t)}
                    </p>
                    <div className="row">
                      Budget{" "}
                      <b>{t.budgets.Total ? fmt(t.budgets.Total) : "Unset"}</b>
                    </div>
                    <div className="row">
                      Expenses <b>{fmt(data.spent)}</b>
                    </div>
                    <div className="row">
                      Fund left <b>{fmt(data.fund)}</b>
                    </div>
                    <div className="row">
                      {t.organizer === user && (
                        <Btn
                          variant="ghost"
                          onClick={() => {
                            if (
                              confirm(
                                t.archived
                                  ? "Restore this trip?"
                                  : "Archive this trip for everyone?",
                              )
                            )
                              save("archive", {}, t.id).catch(error);
                          }}
                        >
                          <Archive />
                          {t.archived ? "Restore" : "Archive"}
                        </Btn>
                      )}
                      <Btn asChild>
                        <Link to={base + "/" + t.id}>
                          View Trip <ArrowRight />
                        </Link>
                      </Btn>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null;
      })}
      {!visible.some((t) => ["All", "Archived", status(t)].includes(group)) && (
        <Empty>No matching trips. Try another filter.</Empty>
      )}
    </>
  );
}
function Details({ trip, file }: { trip?: Trip; file: (f?: File) => void }) {
  return (
    <>
      <Field
        label="Trip name"
        name="name"
        defaultValue={trip?.name}
        placeholder="Manali Getaway"
        required
        maxLength={90}
      />
      <Field
        label="Destination"
        name="destination"
        defaultValue={trip?.destination}
        required
      />
      <div className="two">
        <Field
          label="Start date"
          type="date"
          name="start"
          defaultValue={trip?.start || today()}
          required
        />
        <Field
          label="End date"
          type="date"
          name="end"
          defaultValue={trip?.end || today()}
          required
        />
      </div>
      {!trip && (
        <Pick
          label="Currency"
          name="currency"
          items={["INR", "USD", "EUR", "GBP", "AUD", "SGD", "AED"]}
        />
      )}
      <Field
        label="Cover image (optional, public by link)"
        type="file"
        accept="image/jpeg,image/webp,image/png"
        onChange={(e) => file(e.target.files?.[0])}
      />
    </>
  );
}
function Wizard() {
  const { user, profile, busy, save, demo } = useTrip();
  const [step, next] = useState(1),
    [file, setFile] = useState<File>(),
    [text, set] = useState(""),
    [custom, toggle] = useState(false);
  const [draft, change] = useState<Trip>(() => ({
    id: uid(),
    organizer: user,
    name: "",
    destination: "",
    start: today(),
    end: today(),
    currency: "INR",
    members: [
      {
        id: uid(),
        name: profile.name,
        user_id: user,
        expected: 0,
        custodian: true,
      },
    ],
    budgets: {},
    entries: [],
    completed: false,
    archived: false,
    revision: 0,
  }));
  const add = () => {
    if (text.trim()) {
      change({
        ...draft,
        members: [
          ...draft.members,
          { id: uid(), name: text.trim(), custodian: false, expected: 0 },
        ],
      });
      set("");
    }
  };
  const [invite, wantsInvite] = useState(false);
  const [estimate, plan] = useState(""),
    [equal, each] = useState("");
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        try {
          if (step === 1) {
            const info = Object.fromEntries(f) as Record<string, string>;
            check(info.start <= info.end, "End date must follow the start.");
            check(
              info.name.trim() && info.destination.trim(),
              "Enter a trip name and destination.",
            );
            change({ ...draft, ...info });
            next(2);
            return;
          }
          if (step === 2) {
            if (text.trim()) add();
            next(3);
            return;
          }
          const members = draft.members.map((m) => ({
            ...m,
            custodian: m.id === f.get("holder"),
            expected: minor(String(custom ? f.get(m.id) : equal) || "0"),
          }));
          const trip = {
            ...draft,
            members,
            budgets: { Total: minor(estimate || "0") },
            cover: await upload(file, user, demo),
          };
          if (invite) sessionStorage.setItem("inviteAfterCreation", trip.id);
          await save("create", trip, trip.id);
        } catch (err) {
          error(err);
        }
      }}
    >
      <small>
        Step {step} of 3 ·{" "}
        {["Trip details", "Add members", "Budget and contributions"][step - 1]}
      </small>
      <progress max={3} value={step} />
      <div className={step === 1 ? "stack" : "hidden"}>
        <Details file={setFile} />
      </div>
      {step === 2 && (
        <>
          <div className="row">
            <Field
              label="Member name"
              value={text}
              maxLength={80}
              onChange={(e) => set(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <Btn variant="outline" type="button" onClick={add}>
              Add
            </Btn>
          </div>
          {draft.members.map((m, i) => (
            <div className="row" key={m.id}>
              <b>{m.name}</b>
              {i ? (
                <button
                  type="button"
                  onClick={() =>
                    change({
                      ...draft,
                      members: draft.members.filter((x) => m !== x),
                    })
                  }
                >
                  Remove
                </button>
              ) : (
                "You"
              )}
            </div>
          ))}
          {!demo && (
            <label>
              <input
                type="checkbox"
                checked={invite}
                onChange={(e) => wantsInvite(e.target.checked)}
              />{" "}
              Generate a link or email-restricted code after creation
            </label>
          )}
          <p>
            Names work without accounts.{" "}
            {demo
              ? "Invitations are available on signed-in trips."
              : "After creation, use Invite Members to share a secure code or link."}
          </p>
        </>
      )}
      {step === 3 && (
        <>
          <Amount
            label={"Trip budget · " + draft.currency + " (optional)"}
            value={estimate}
            onChange={(e) => plan(e.target.value)}
          />
          <Pick
            label="Expected contributions"
            items={["Equal", "Custom"]}
            onChange={(e) => toggle(e.target.value === "Custom")}
          />
          {custom ? (
            draft.members.map((m) => (
              <Amount label={m.name} name={m.id} key={m.id} />
            ))
          ) : (
            <Amount
              label="Per member (optional)"
              value={equal}
              onChange={(e) => each(e.target.value)}
            />
          )}
          <Pick
            label="Fund custodian"
            name="holder"
            items={draft.members.map((m) => [m.id, m.name])}
          />
          <p>
            Expectations don’t move money. Record contributions when received.
          </p>
          <div className="notice">
            <b>
              {draft.name} · {draft.destination}
            </b>
            <p>
              {dates(draft)} · {draft.members.length} members ·{" "}
              {estimate || "No"} budget {estimate && draft.currency}
            </p>
          </div>
        </>
      )}
      <div className="actions">
        {step > 1 && (
          <Btn type="button" variant="outline" onClick={() => next(step - 1)}>
            Back
          </Btn>
        )}
        <Btn disabled={busy} type="submit">
          {step === 3 ? "Create Trip" : "Continue"}
          <ArrowRight />
        </Btn>
      </div>
    </form>
  );
}
export function TripModal({ type, member }: { type: string; member?: Member }) {
  const { profile, admin, open, demo, trip, save, user, busy, base } =
    useTrip();
  const [code, set] = useState(""),
    [file, setFile] = useState<File>(),
    nav = useNavigate(),
    client = useQueryClient();
  if (type === "Create Trip") return <Wizard />;
  if (type === "Reset demo")
    return (
      <>
        <p>
          This removes all practice trips and restores the original sample
          ledger.
        </p>
        <Btn variant="danger" onClick={() => save("reset").catch(error)}>
          Reset everything
        </Btn>
      </>
    );
  if (type === "Settings" && (!admin || trip.completed))
    return (
      <div className="card stack">
        <h1>Trip settings</h1>
        <p>
          {trip.name} · {dates(trip)} · {status(trip)}
        </p>
        <p>
          {trip.completed
            ? "The ledger is locked."
            : "Only the organizer can change settings."}
        </p>
      </div>
    );
  if (code)
    return (
      <>
        <p>Single-use invitation · expires in 7 days</p>
        <b className="break-all">{code}</b>
        <Btn onClick={() => copy(location.origin + "/?join=" + code)}>
          <Copy />
          Copy link
        </Btn>
        <Btn variant="outline" onClick={() => copy(code)}>
          Copy code
        </Btn>
      </>
    );
  return (
    <form
      className={"stack " + (type === "Settings" ? "card" : "")}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          v = (k: string) => String(f.get(k) || "").trim();
        try {
          if (type === "Profile") {
            await save(
              "profile",
              {
                name: v("name"),
                upi: v("upi"),
                avatar: (await upload(file, user, demo)) || profile.avatar,
              },
              user,
            );
            return;
          }
          if (type === "Join trip") {
            await save("join", {}, v("code").split("join=").pop());
            sessionStorage.removeItem("invitation");
            return;
          }
          if (type === "Invite Members") {
            set(
              await save("invite", {
                id: v("member") || null,
                email: v("email"),
              }),
            );
            return;
          }
          if (type === "Settings") {
            check(v("start") <= v("end"), "Check the trip dates.");
            await save("settings", {
              name: v("name"),
              destination: v("destination"),
              start: v("start"),
              end: v("end"),
              cover: (await upload(file, user, demo)) || trip.cover,
            });
            return;
          }
          await save("member", {
            id: member?.id || uid(),
            name: v("name"),
            expected: minor(v("amount") || "0"),
            custodian: f.has("custodian"),
          });
        } catch (err) {
          error(err);
        }
      }}
    >
      {type === "Profile" ? (
        <>
          <Avatar m={{ ...trip?.members[0], ...profile }} />
          <Field
            name="name"
            label="Display name"
            defaultValue={profile.name}
            required
          />
          <Field
            name="upi"
            label="UPI ID (optional, shared with trip members)"
            pattern="[A-Za-z0-9._\-]{2,100}@[A-Za-z0-9.\-]{2,60}"
            defaultValue={profile.upi || ""}
          />
          <Field
            type="file"
            label="Profile picture (public by link)"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0])}
          />
          <Submit disabled={busy}>Save profile</Submit>
          {!demo && (
            <Btn
              type="button"
              variant="outline"
              onClick={async () => {
                await signOut(user);
                client.clear();
                nav("/");
              }}
            >
              <LogOut />
              Log out
            </Btn>
          )}
        </>
      ) : type === "Join trip" ? (
        <>
          <Field
            label="Invitation code or link"
            name="code"
            required
            defaultValue={sessionStorage.invitation || ""}
          />
          <Submit disabled={busy}>Join trip</Submit>
        </>
      ) : type === "Invite Members" ? (
        <>
          <Pick
            label="Invitation for"
            name="member"
            items={[
              ["", "New member"],
              ...trip.members
                .filter((m) => !m.user_id)
                .map((m) => [m.id, m.name] as [string, string]),
            ]}
          />
          <Field
            name="email"
            type="email"
            label="Restrict to email (optional)"
          />
          <p>
            Send this link yourself to the person you trust. Anyone with an
            unrestricted link can claim the selected place.
          </p>
          <Submit disabled={busy}>Generate invitation</Submit>
        </>
      ) : type === "Settings" ? (
        <>
          <h1>Trip settings</h1>
          <Details trip={trip} file={setFile} />
          <Submit disabled={busy}>Save settings</Submit>
          <Btn
            type="button"
            variant="outline"
            onClick={() => open("Add member")}
          >
            Add member
          </Btn>
          <Btn
            type="button"
            variant="danger"
            onClick={() => {
              if (
                confirm("Complete this trip and permanently lock its ledger?")
              )
                save("complete")
                  .then(() => nav(base))
                  .catch(error);
            }}
          >
            Finalize trip
          </Btn>
        </>
      ) : (
        <>
          <Field
            label="Name"
            name="name"
            required
            defaultValue={member?.name}
            readOnly={!!member?.user_id}
          />
          <Amount
            label="Expected contribution"
            name="amount"
            defaultValue={num(member?.expected || 0)}
          />
          <label>
            <input
              type="checkbox"
              name="custodian"
              defaultChecked={member?.custodian}
            />{" "}
            Fund custodian
          </label>
          <Submit disabled={busy}>Save member</Submit>
        </>
      )}
    </form>
  );
}
