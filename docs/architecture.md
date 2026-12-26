# Architecture

```mermaid
flowchart LR
  A[React Router / Vite PWA] --> Q[TanStack Query]
  A --> F[Integer ledger projection]
  A --> D[(Demo IndexedDB)]
  A --> O[(User-scoped outbox)]
  O --> C
  Q --> C[Supabase JS]
  C --> U[Auth]
  C --> S[Private proof storage]
  C --> P[Public profile and cover images]
  C --> R[command and snapshot RPCs]
  R --> B[(PostgreSQL ledger)]
  B --> V[Trip revision]
  V --> T[Realtime]
  T --> Q
```

## Entity relationships

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : identifies
  PROFILES ||--o{ TRIPS : organizes
  PROFILES o|--o{ TRIP_MEMBERS : claims
  TRIPS ||--|{ TRIP_MEMBERS : includes
  TRIPS ||--o{ TRIP_INVITATIONS : issues
  TRIP_MEMBERS o|--o{ TRIP_INVITATIONS : reserves
  TRIP_MEMBERS ||--o| FUND_ACCOUNTS : holds
  TRIPS ||--o{ BUDGETS : plans
  CATEGORIES ||--o{ BUDGETS : classifies
  TRIPS ||--o{ LEDGER_ENTRIES : contains
  PROFILES ||--o{ LEDGER_ENTRIES : records
  LEDGER_ENTRIES ||--o| EXPENSES : details
  CATEGORIES ||--o{ EXPENSES : classifies
  EXPENSES ||--|{ EXPENSE_PAYMENTS : funded
  EXPENSES ||--|{ EXPENSE_SPLITS : allocated
  TRIP_MEMBERS ||--o{ EXPENSE_PAYMENTS : pays
  TRIP_MEMBERS ||--o{ EXPENSE_SPLITS : participates
  EXPENSES ||--o{ REFUNDS : reverses
  LEDGER_ENTRIES ||--o| FINANCIAL_TRANSACTIONS : details
  FINANCIAL_TRANSACTIONS ||--o| CONTRIBUTIONS : identifies
  FINANCIAL_TRANSACTIONS ||--o| SETTLEMENTS : identifies
  LEDGER_ENTRIES ||--o| RECEIPTS : attaches
  TRIPS ||--o{ NOTIFICATIONS : announces
  TRIPS ||--o{ AUDIT_LOGS : audits
```

## Accounting

One ledger header owns each event’s UUID, author, amount, status and timestamp. Source and allocation rows describe expense legs. Peer or fund transactions use sender and receiver references. A prefix of @ in the RPC projection identifies a custodian’s clearing account separately from personal money. A positive member balance is a credit. A fund’s remaining cash is a negative clearing balance. Their signed sum must be zero.

For a person, start with confirmed contributions plus personal spending plus money sent. Subtract allocated shares, personal refunds, money received, reimbursements, returned contributions and fund payouts. Merchant refunds reduce both funding and allocations. The UI prorates partial refunds against remaining amounts. PostgreSQL caps each reversal by the original legs. A correction reverses the old expense and creates a replacement in one transaction.

All supported currencies have two decimal places. Amounts enter as decimal strings, become safe integers and persist as bigint. Weighted allocations use BigInt products and largest remainders with member-ID tie breaking. Budget percentages and average displays truncate. Matching spends fund accounts first, then debtors in member order against creditors sorted by descending credit. It simplifies payments without promising the globally smallest number of transfers.

## Consistency and access

The public RPCs run as the caller with an empty search path. They delegate to private implementations running as their owner with a fixed search path. These implementations check auth.uid(), membership, organizer rights and permitted transitions. Direct client writes are revoked. Internal tables have RLS with default denial. Direct reads are limited to the user's own profile, trip rows, trip notifications and organizer audits. Other reads use the scoped snapshot RPC. Signed URLs for attachments expire after 120 seconds.

The command function locks the trip before posting, confirming, rejecting or reversing. A repeated UUID is idempotent for the same author and trip. A failed invariant rolls the transaction back. Balances are derived on read. Realtime broadcasts trip revision changes, which invalidate the local query. A periodic refresh backs up the subscription. An offline record is queued under its author and UUID and stays separate from confirmed balances until replay succeeds. Sign-out clears the account snapshot. Unsent drafts stay on the device until replay or explicit discard.

This design loads each accessible trip as a snapshot. Before supporting large ledgers, benchmark the RPCs, paginate history, narrow invalidations and consider incremental projections verified against the ledger. Concurrent requests in embedded tests use a single PostgreSQL connection. Test independent clients against a staging database before declaring concurrency performance.
