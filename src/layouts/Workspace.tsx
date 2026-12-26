import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { LazyMotion, domAnimation, m, useReducedMotion } from "framer-motion";
import {
  Home,
  Map,
  Receipt,
  Wallet,
  Users,
  ArrowRightLeft,
  Scale,
  Goal,
  FileChartColumn,
  Settings,
  PanelLeftClose,
  Bell,
  Plus,
  Ellipsis,
  CloudOff,
  RefreshCw,
} from "lucide-react";
import { Context, useTrip, type DialogState } from "../app/context";
import { Logo, Theme, Btn, Avatar, Modal, error } from "../components/ui";
import {
  db,
  load,
  command,
  sandbox,
  watch,
  queue,
  pending,
  discard,
  flush,
  signOut,
  type Profile,
} from "../services/api";
import {
  calculate,
  money,
  owner,
  check,
  validateChange,
  type Entry,
} from "../lib/finance";
import { Trips, TripModal } from "../features/trips/Trips";
import { Overview, MemberPanel, Budget } from "../pages/Overview";
import { History, Detail } from "../features/transactions/History";
import { Balances, Payment } from "../features/settlements/Balances";
import Expense from "../features/expenses/Expense";
import Fund from "../features/contributions/Fund";
const Report = lazy(() => import("../features/reports/Report"));
const pages = [
  ["overview", "Overview", Home],
  ["trips", "My Trips", Map],
  ["expenses", "Expenses", Receipt],
  ["fund", "Shared Fund", Wallet],
  ["members", "Members", Users],
  ["transactions", "Transactions", ArrowRightLeft],
  ["balances", "Balances", Scale],
  ["budget", "Budget", Goal],
  ["reports", "Reports", FileChartColumn],
  ["settings", "Settings", Settings],
] as const;
export default function Workspace({ demo }: { demo: boolean }) {
  const [account, set] = useState<Profile | null | undefined>(
    demo ? { id: "A", name: "Aarav" } : undefined,
  );
  useEffect(() => {
    if (demo || !db) return;
    const { data } = db.auth.onAuthStateChange((_, session) => {
      const u = session?.user;
      set(
        u
          ? {
              id: u.id,
              name:
                u.user_metadata.name ||
                u.user_metadata.full_name ||
                u.email?.split("@")[0] ||
                "Traveler",
            }
          : null,
      );
    });
    return () => data.subscription.unsubscribe();
  }, [demo]);
  if (!demo && (!db || account === null))
    return <Navigate to="/auth/login" replace />;
  return account ? (
    <Session key={account.id} account={account} demo={demo} />
  ) : (
    <div className="skeleton" />
  );
}
function Session({ account, demo }: { account: Profile; demo: boolean }) {
  const { tripId, page = "overview" } = useParams(),
    nav = useNavigate(),
    client = useQueryClient(),
    user = account.id,
    base = demo ? "/demo" : "/app";
  const [dialog, show] = useState<DialogState>(),
    [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [online, connected] = useState(navigator.onLine),
    [compact, toggle] = useState(false);
  const reduce = useReducedMotion();
  const home = useQuery({
    queryKey: ["home", demo, user],
    queryFn: () => load(user, demo, account),
    refetchInterval: demo ? false : 60000,
  });
  const outbox = useQuery({
    queryKey: ["drafts", user],
    queryFn: () => pending(user),
  });
  const refresh = useCallback(
    () => client.invalidateQueries({ queryKey: ["home", demo, user] }),
    [client, user, demo],
  );
  const sync = useCallback(async () => {
    connected(navigator.onLine);
    if (!demo && navigator.onLine) await flush(user);
    await client.invalidateQueries({ queryKey: ["drafts", user] });
    await refresh();
  }, [demo, user, client, refresh]);
  useEffect(() => {
    const offline = () => connected(false);
    window.addEventListener("online", sync);
    window.addEventListener("offline", offline);
    const unwatch = watch(refresh);
    if (!demo) void sync();
    const channel =
      !demo && db
        ? db
            .channel("workspace-" + user)
            .on(
              "postgres_changes",
              { schema: "public", table: "trips", event: "*" },
              () => void refresh(),
            )
            .subscribe()
        : null;
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", offline);
      unwatch();
      if (channel) void db!.removeChannel(channel);
    };
  }, [demo, user, sync, refresh]);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (!demo && !tripId && sessionStorage.invitation)
      show({ type: "Join trip" });
    else if (!demo && tripId && sessionStorage.inviteAfterCreation === tripId) {
      show({ type: "Invite Members" });
      sessionStorage.removeItem("inviteAfterCreation");
    } else show(page === "add" ? { type: "Add Expense" } : undefined);
  }, [page, tripId, demo]);
  if (!home.data)
    return home.error ? (
      <div className="auth">
        <div className="card stack">
          <Logo />
          <p>{home.error.message}</p>
          <Btn onClick={() => home.refetch()}>Try again</Btn>
          <Btn variant="outline" onClick={() => signOut(user)}>
            Log out
          </Btn>
        </div>
      </div>
    ) : (
      <div className="skeleton" />
    );
  const { trips, profile, alerts } = home.data,
    trip = trips.find((t) => t.id === tripId) ?? trips[0],
    me = trip
      ? trip.members.find((m) => m.user_id === user)!
      : { ...profile, expected: 0, custodian: false, user_id: user },
    admin = trip?.organizer === user;
  const stats = calculate(
    trip?.members.map((m) => m.id) || [],
    trip?.entries || [],
  );
  const fmt = (n: number) => money(n, trip.currency);
  const name = (id: string) =>
    (id.startsWith("@") ? "Fund · " : "") +
    (trip.members.find((m) => m.id === owner(id))?.name ?? "Unknown");
  const open = (type: string, data = {}) => show({ type, ...data });
  const close = () => {
    show(undefined);
    if (page === "add" || tripId === "new")
      nav(tripId === "new" ? base : base + "/" + trip.id, { replace: true });
  };
  const save = async (op: string, d: object = {}, t = trip?.id) => {
    check(!lock.current, "Already saving.");
    lock.current = true;
    setBusy(true);
    try {
      if (op === "complete")
        check(
          !drafts.some((d) => d.trip === t),
          "Resolve pending offline expenses before closing the trip.",
        );
      if (op === "post")
        validateChange(
          trip.members.map((m) => m.id),
          trip.entries,
          d as Entry,
        );
      let result = t;
      if (demo) result = await sandbox(op, t, d);
      else {
        const offlineCapable =
          op === "post" &&
          (d as Entry).kind === "Expense" &&
          !(d as Entry).replaces;
        try {
          if (!navigator.onLine) throw Error("Offline");
          result = await command(op, t, d);
        } catch (e) {
          if (
            !offlineCapable ||
            (navigator.onLine && !/fetch|network/i.test((e as Error).message))
          )
            throw e;
          await queue({ trip: t, entry: d as Entry, user });
          await outbox.refetch();
          toast.info("Saved offline · pending sync");
          close();
          return t;
        }
      }
      await refresh();
      if (op !== "invite") {
        show(undefined);
        toast.success(
          op === "post"
            ? (d as Entry).replaces
              ? "Expense updated"
              : "Transaction saved"
            : "Saved",
        );
      }
      if (["create", "join"].includes(op))
        nav(base + "/" + result, { replace: true });
      else if (op === "reset") nav("/demo/demo");
      else if (page === "add") nav(base + "/" + trip.id, { replace: true });
      return result;
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };
  const link = (p: string) =>
    p === "trips" || !trip ? base : base + "/" + trip.id + "/" + p;
  const list = !trip || !tripId || tripId === "new";
  const menu = (mobile = false) =>
    pages.map(([path, label, Icon]) => (
      <Link
        key={path}
        title={label}
        aria-label={label}
        className={(list ? path === "trips" : path === page) ? "active" : ""}
        to={link(path)}
        onClick={() => {
          show(undefined);
          if (mobile) window.scrollTo(0, 0);
        }}
      >
        <Icon />
        {(!compact || mobile) && label}
      </Link>
    ));
  const drafts = outbox.data ?? [];
  const modal = tripId === "new" ? { type: "Create Trip" } : dialog;
  return (
    <Context.Provider
      value={{
        ...home.data,
        demo,
        user,
        admin,
        trip,
        me,
        stats,
        base,
        name,
        fmt,
        page,
        open,
        close,
        save,
        busy,
        drafts,
      }}
    >
      <div className={"workspace " + (compact ? "compact" : "")}>
        <aside>
          {compact ? (
            <Link to="/">
              <img width="37" src="/icon.svg" alt="TripSplit" />
            </Link>
          ) : (
            <Logo />
          )}
          <nav>
            {trip ? (
              menu()
            ) : (
              <Link to={base}>
                <Map />
                Trips
              </Link>
            )}
          </nav>
          <Btn
            variant="ghost"
            aria-label="Toggle sidebar"
            onClick={() => toggle(!compact)}
          >
            <PanelLeftClose />
            {!compact && "Collapse"}
          </Btn>
        </aside>
        <div className="content">
          <header className="bar row">
            <div className="flex items-center gap-2 min-w-0">
              <Link className="mobileLogo" to={base}>
                <img width="36" src="/icon.svg" alt="My trips" />
              </Link>
              {trip ? (
                <select
                  aria-label="Select trip"
                  value={list ? "" : trip.id}
                  onChange={(e) => nav(base + "/" + e.target.value)}
                >
                  <option value="">My Trips</option>
                  {trips.map((t) => (
                    <option value={t.id} key={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <b>My Trips</b>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Theme />
              <Btn
                size="icon"
                variant="ghost"
                aria-label="Notifications"
                onClick={() => open("Notifications")}
              >
                <Bell />
              </Btn>
              <button aria-label="Profile menu" onClick={() => open("Profile")}>
                <Avatar m={{ ...me, ...profile }} />
              </button>
            </div>
          </header>
          {demo && (
            <div className="notice row">
              <span>Demo · saved on this device</span>
              <button onClick={() => open("Reset demo")}>Reset demo</button>
              <Link to="/">Exit</Link>
            </div>
          )}
          {(!online || drafts.length > 0 || home.isRefetchError) && (
            <div className="notice warn row">
              <CloudOff />
              {online ? "Sync needs attention" : "Offline"} · {drafts.length}{" "}
              pending{" "}
              <button onClick={() => open("Sync status")}>Review</button>
            </div>
          )}
          <LazyMotion features={domAnimation}>
            <m.main
              className="body stack"
              key={tripId + page}
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              {list ? (
                <Trips />
              ) : page === "budget" ? (
                <Budget />
              ) : page === "members" ? (
                <MemberPanel />
              ) : page === "balances" ? (
                <Balances />
              ) : page === "transactions" || page === "expenses" ? (
                <History />
              ) : page === "fund" ? (
                <Fund />
              ) : page === "reports" ? (
                <Suspense fallback={<div className="skeleton" />}>
                  <Report />
                </Suspense>
              ) : page === "settings" ? (
                <TripModal type="Settings" />
              ) : (
                <Overview />
              )}
            </m.main>
          </LazyMotion>
        </div>
        {trip && (
          <nav className="bottom">
            {[0, 2, -1, 6, -2].map((i) => {
              if (i < 0)
                return i === -1 ? (
                  <button key={i} onClick={() => open("Quick actions")}>
                    <Plus />
                    Add
                  </button>
                ) : (
                  <button key={i} onClick={() => open("More")}>
                    <Ellipsis />
                    More
                  </button>
                );
              const [p, label, Icon] = pages[i];
              return (
                <Link
                  className={!list && page === p ? "active" : ""}
                  key={i}
                  to={link(p)}
                >
                  <Icon />
                  {i ? label : "Home"}
                </Link>
              );
            })}
          </nav>
        )}
        {modal && (
          <Modal title={modal.type} close={close}>
            <div className="stack">
              {modal.type === "More" ? (
                <nav className="more">{menu(true)}</nav>
              ) : modal.type === "Sync status" ? (
                <>
                  {drafts.map((d) => (
                    <div key={d.entry.id} className="stack">
                      <b>{d.entry.title} · pending</b>
                      <p>{d.failure}</p>
                      <Btn
                        variant="outline"
                        onClick={async () => {
                          if (confirm("Discard this offline expense?")) {
                            await discard(d);
                            await outbox.refetch();
                          }
                        }}
                      >
                        Discard draft
                      </Btn>
                    </div>
                  ))}
                  <Btn onClick={() => sync().catch(error)}>
                    <RefreshCw />
                    Retry sync
                  </Btn>
                </>
              ) : modal.type === "Notifications" ? (
                alerts.length ? (
                  alerts.map((a, i) => (
                    <p key={i}>
                      {a.message}
                      <br />
                      <small>{new Date(a.created_at).toLocaleString()}</small>
                    </p>
                  ))
                ) : (
                  <p>No notifications yet.</p>
                )
              ) : (
                <DialogBody
                  key={modal.type + (modal.entry?.id ?? "")}
                  dialog={modal}
                />
              )}
            </div>
          </Modal>
        )}
      </div>
    </Context.Provider>
  );
}
function DialogBody({ dialog: d }: { dialog: DialogState }) {
  const { open, trip } = useTrip();
  switch (d.type) {
    case "Add Expense":
    case "Edit expense":
      return <Expense entry={d.entry} />;
    case "Quick actions":
      return trip.completed ? (
        <p>This trip is complete.</p>
      ) : (
        [
          "Add Expense",
          "Add Contribution",
          "Record Transfer",
          "Record Settlement",
        ].map((label) => (
          <Btn key={label} variant="outline" onClick={() => open(label)}>
            {label}
          </Btn>
        ))
      );
    case "Add Contribution":
    case "Record Transfer":
    case "Record Settlement":
    case "Pay via UPI":
      return <Payment type={d.type} plan={d.plan} />;
    case "Details":
    case "Merchant refund":
      return <Detail entry={d.entry!} refund={d.type !== "Details"} />;
    case "Member balance":
      return <MemberPanel member={d.member} />;
    default:
      return <TripModal type={d.type} member={d.member} />;
  }
}
