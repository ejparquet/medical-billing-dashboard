# Ledgerline — Medical Billing Platform

A multi-client revenue cycle concept for independent medical billing companies. Static HTML pages (Tailwind via CDN) sharing one data layer, light and dark themes.

**Demo data is generated, with no real patient information.** Imported files are added on top of it, and the top bar says which you are looking at.

Ledgerline is a layer on top of each practice's billing system: claims are still sent and payments still posted there. Ledgerline reads their exports and remittances, and tracks the work (appeals, follow-ups, resubmissions, posting, statements) until each dollar is collected.

## Who logs in, and where they land

| Role | Demo person | Home | Can open |
|---|---|---|---|
| Owner | Morgan Hale | Portfolio | Portfolio, work queue, denials, payments, team, client reports, portal preview, admin |
| Billing lead | Dana Reyes | Portfolio | Everything except admin. My day shows unassigned claims to hand out |
| Biller | Jordan Pike, Ama Mensah, Luis Ortega | My day (Luis: Payments) | My day, work queue, denials, payments, only for their assigned practices |
| Coder | Priya Nair | Denials, coding review | Denial patterns and coding review for assigned practices |
| Practice user | Dr. Ellen Park (Cedar Ridge) | Client portal | Their own practice only, read-only except answering requests |
| Admin | Sam Ito | Admin | Users and permissions, onboarding, imports, audit log |

Start at `login.html`. For now any username and password works: pick who to sign in as, or type a demo person's name (for example "jordan") to pick them. Every page sends you to sign in first, and "Sign out" is in the profile menu.

Switch roles with the "Preview as" menu (top right), or add `?as=owner|manager|jordan|ama|luis|coder|client|admin` to any URL. Opening a page a role cannot see sends you to that role's home.

## Pages

- `today.html` — **My day**: a biller's claims in priority order (dollars at stake × deadline urgency, overdue follow-ups pushed up), progress for the day, appeals sent with their stage and outcome.
- `glass.html` — **Portfolio**: practice health, collections, KPIs, aging by payer, practice comparison.
- `queue.html` — **Work queue**: appeals due, filing limits, underpayments and appeals sent. Bulk assignment for the lead and owner.
- `denials.html` — **Denials**: patterns by reason code, payer, CPT, provider and practice with a drill-down heatmap and fix-at-the-source suggestions; aging buckets with escalation; filing deadlines; credentialing gaps; coding review.
- `payments.html` — **Payments**: ERA posting and exceptions, month-end close (deposits vs. remittances vs. posted), patient balances through statements to collections.
- `team.html` — **Team**: productivity per person, workload against capacity, practice assignments, escalations, room for a new client.
- `report.html` — **Client reports**: month-end report per practice, send through the portal or on a schedule.
- `portal.html` — **Client portal**: requests from the billing team, collections, denial and A/R trends, statements, invoice with fee calculation.
- `import.html` — **Import data**: a claims export (CSV) from a practice's billing system or an 835 remittance from the clearinghouse. Columns are guessed from their names, can be changed, and are remembered per practice. A review shows where each row will go and which rows are skipped and why. Imported records join the work queue, denial patterns, aging, underpaid, payments, patient balances and portfolio totals; re-importing the same claims replaces them, and an import can be removed. Try it with `samples/sample-claims.csv` and `samples/sample-remittance.835`. Files are read in the browser and saved in this browser only.
- `admin.html` — **Admin**: users and practice access, role permission matrix, onboarding checklist, column mapping for imports, audit log.

## Claim actions (shared drawer)

Appeal, payer call, follow-up date, assign, fix and resubmit, provider sign-off, underpayment dispute and bundling, appeal stage and outcome, and the coder's documentation request (which shows up in that practice's portal).

## Code

- `assets/data.js`, `assets/data-ext.js` — seeded demo data. Workflow changes persist for the browser tab (sessionStorage).
- `assets/roles.js` — personas, page permissions, practice scope, alerts, app bar.
- `assets/claims.js` — claim drawer and every claim action.
- `assets/ui.js`, `assets/glass.css`, `assets/icons.js` — shared helpers, styles, icons.

## Run locally
```bash
node serve.mjs            # http://localhost:3000 (PORT=4817 node serve.mjs to change)
```
