import {
  ArrowRight,
  Play,
  Menu,
  Wallet,
  ChartPie,
  Radio,
  Handshake,
  Target,
  History,
  CalendarDays,
  Plus,
  ReceiptText,
  ArrowDownLeft,
  Users,
  ChevronRight,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import {
  Logo,
  Theme,
  Btn,
  Faces,
  dates,
  BadgeIcon,
  Modal,
} from "../components/ui";
import { calculate, money, ratio } from "../lib/finance";
import { sample } from "../features/trips/demo";
const demo = sample(),
  data = calculate(
    demo.members.map((m) => m.id),
    demo.entries,
  );
const features = [
  [
    Wallet,
    "Shared Trip Wallet",
    "See who contributed, who holds the cash and what’s left to spend.",
  ],
  [
    ChartPie,
    "Smart Expense Splitting",
    "Split equally, by percentage, by shares or down to the last paise.",
  ],
  [
    Radio,
    "Real-Time Expense Tracking",
    "Keep the group up to date as everyone adds expenses.",
  ],
  [
    Handshake,
    "Automatic Settlements",
    "Get a clear list of who pays whom, including money left in the fund.",
  ],
  [
    Target,
    "Budget Management",
    "Set a trip budget and check spending by category.",
  ],
  [
    History,
    "Complete Expense History",
    "Find a receipt, trace a payment or review the numbers behind a balance.",
  ],
] as const;
const info = {
  "Privacy policy":
    "Account data and ledger entries are stored in Supabase. Trip members can see shared expenses, payment proof, names and optional UPI IDs. Profile pictures and trip covers are public by link. Demo changes and offline drafts stay in this browser. Sign out before sharing this device. Contact your trip organizer for membership or record corrections.",
  Terms:
    "TripSplit records payments reported by your group. You remain responsible for verifying amounts, recipients and receipts. Opening a payment app does not confirm a transfer. Only share information you have permission to share.",
  Support:
    "Start with Explore Demo. To join a real trip, sign in and enter the code from your organizer. For a wrong expense, open Expenses, choose the entry and edit or reverse it. For a missing payment, ask the recipient to confirm it in Transactions. Never share your PIN or OTP.",
};
function Preview() {
  return (
    <section className="preview" aria-label="Sample trip dashboard">
      <div className="row">
        <div className="flex items-center gap-3">
          <div className="thumb" />
          <div>
            <div className="flex gap-3 items-center">
              <h2>{demo.name}</h2>
              <span className="status">Ongoing</span>
            </div>
            <p className="inlineMeta">
              <CalendarDays />
              {dates(demo)} <span>·</span>
              <Users />
              <span className="memberCount">{demo.members.length} members</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-5">
          <Faces trip={demo} />
          <Btn asChild size="sm">
            <Link to="/demo/demo/add">
              <Plus />
              Add Expense
            </Link>
          </Btn>
        </div>
      </div>
      <div className="previewStats">
        <article className="green">
          <div>
            <Wallet />
            Shared Fund
          </div>
          <strong>{money(data.fund)}</strong>
          <small>Remaining of {money(data.contributions)}</small>
          <progress
            aria-label="Fund used"
            max="100"
            value={ratio(data.fundSpent, data.contributions)}
          />
        </article>
        <article>
          <div>
            <ReceiptText />
            Total Expenses
          </div>
          <strong>{money(data.spent)}</strong>
          <small>
            Across {demo.entries.filter((e) => e.kind === "Expense").length}{" "}
            expenses
          </small>
        </article>
        <article>
          <div>
            <ArrowDownLeft />
            You’ll Receive
          </div>
          <strong className="positive">{money(data.members.A.net)}</strong>
          <Link to="/demo/demo/balances">
            View balances <ArrowRight size={16} />
          </Link>
        </article>
      </div>
      <div className="previewLower">
        <div>
          <div className="row">
            <h3>Recent expenses</h3>
            <Link to="/demo/demo/expenses">
              View all <ChevronRight size={15} />
            </Link>
          </div>
          {demo.entries
            .slice(3)
            .reverse()
            .map((e) => (
              <div className="listRow" key={e.id}>
                <BadgeIcon category={e.category} />
                <b>{e.title}</b>
                <b className="ml-auto">{money(e.amount)}</b>
              </div>
            ))}
        </div>
        <div>
          <h3>Spending by category</h3>
          <div className="flex items-center gap-5 mt-4">
            <div
              className="donut"
              style={{
                background:
                  "conic-gradient(#029e76 0 " +
                  ratio(data.categories.Accommodation, data.spent) +
                  "%, #feb94b 0 " +
                  (100 - ratio(data.categories["Taxi / Auto"], data.spent)) +
                  "%, #8091fa 0)",
              }}
            />
            {
              <div>
                {Object.keys(data.categories).map((k) => (
                  <p className="legend" key={k}>
                    {k}
                  </p>
                ))}
              </div>
            }
          </div>
        </div>
      </div>
    </section>
  );
}
export default function Landing() {
  const [menu, setMenu] = useState(false),
    [dialog, set] = useState<keyof typeof info>();
  return (
    <div className="landing" id="home">
      <div className="scene">
        <div className="landscape" />
        <header className="top row">
          <Logo />
          <nav className={menu ? "open" : ""} onClick={() => setMenu(false)}>
            <a href="#home">Home</a>
            <a href="#features">Features</a>
            <a href="#how">How It Works</a>
          </nav>
          <div className="flex items-center gap-2">
            <Theme />
            <Link className="login" to="/auth/login">
              Login
            </Link>
            <Btn asChild>
              <Link to="/auth/signup">
                Get Started <ArrowRight />
              </Link>
            </Btn>
            <Btn
              className="menuToggle"
              size="icon"
              variant="ghost"
              aria-label="Menu"
              onClick={() => setMenu(!menu)}
            >
              <Menu />
            </Btn>
          </div>
        </header>
        <main className="hero">
          <h1>
            Great trips deserve
            <br />
            <span>stress-free expenses.</span>
          </h1>
          <p>
            Create a shared travel fund, track every expense, split costs fairly
            <br className="wide" /> and automatically find out who owes whom.
          </p>
          <div className="heroActions">
            <Btn asChild size="lg">
              <Link to="/auth/signup">
                Create Your Trip <ArrowRight />
              </Link>
            </Btn>
            <Btn asChild size="lg" variant="outline">
              <Link to="/demo/demo">
                <Play fill="currentColor" />
                Explore Demo
              </Link>
            </Btn>
          </div>
        </main>
        <Preview />
      </div>
      <section className="marketing" id="features">
        <h2>One place for every trip expense.</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([Icon, title, desc]) => (
            <article key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="marketing" id="how">
        <h2>How it works</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            "Create a trip",
            "Invite your friends",
            "Track contributions and expenses",
            "Settle everyone’s balance",
          ].map((s, i) => (
            <article key={s}>
              <b>0{i + 1}</b>
              <h3>{s}</h3>
            </article>
          ))}
        </div>
        <Btn asChild>
          <Link to="/auth/signup">
            Get Started <ArrowRight />
          </Link>
        </Btn>
      </section>
      <footer className="row">
        <div>
          <Logo />
          <p>Travel Together. Settle Smarter.</p>
        </div>
        {(Object.keys(info) as (keyof typeof info)[]).map((k) => (
          <button key={k} onClick={() => set(k)}>
            {k}
          </button>
        ))}
      </footer>
      {dialog && (
        <Modal title={dialog} close={() => set(undefined)}>
          <p>{info[dialog]}</p>
        </Modal>
      )}
    </div>
  );
}
