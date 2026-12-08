# Theatre Budget

A mobile-first theatre budgeting app. You build a show's budget by **swiping through cards**, one line at a time, instead of filling in a spreadsheet. The budget follows the commercial layout, split into **pre-production** and **weekly running** costs, with capitalisation and a recoupment schedule.

## How it works

1. **Master list.** Paste your lines into Master list, one `Department, Name` per line, or a `Department:` heading with names under it. Account codes (4100, 4100.001…) are generated for you. Wages lines (cast, stage management, crew) are spotted automatically; tap to change. `examples/master-list.txt` is a ready-made list taken from the SSLD template.
2. **New show.** A few swipeable questions, ending with a **timeline**: weeks of rehearsals → tech & previews → run, in half weeks. Set it from the start date, or work back from the closing date (last performance). The other dates are worked out for you.
3. **Company list.** One person per line, e.g. `Salaries: Tom Hale - Principal`. Each person gets their own card, and a matching generic line is marked "not needed" so nothing is counted twice.
4. **Build.** Every line is a card:
   - Swipe right (**Budget it**) to enter its costs:
     - **Pre-production**: No × Rate × X, one-off.
     - **Weekly running**: No × Rate × X, per week.
     - Wages lines add holiday pay, employer's NI and pension.
     - Leave pre-production X blank (⟲ *Follows rehearsal weeks*) and the line scales with the timeline: fewer rehearsal weeks, lower salaries and room hire. Wages and rehearsal-room lines do this by default.
     - **TTR** on each card: whether its pre-production cost counts towards Theatre Tax Relief, and the UK share.
   - Swipe left (**Not needed**) to skip it.
   - Swipe up (**Later**) to come back to it at the end.
   - **☰ Lines** lists every line with its account code. Tap one to budget it straight away, bring back lines marked not needed, or add new master-list lines.
5. **Income.** A few more cards cover seats, average ticket price, the weekly performance pattern, VAT and box office charges, and the venue deal: box office split with a venue minimum and optional guarantee to you, straight hire, or a guarantee/fee. Then royalties, other income and co-production share. You get:
   - weekly break-even;
   - the % needed to recoup within the run;
   - a recoupment schedule from 100% down to 10% sold.
6. **Track.** Tap **＋** for *Log spend* or *Box office* (tonight's figures). Forecasts switch from projection to actuals as figures are entered.
7. **Share.** More → Share creates a secret link to a live, read-only web page of the budget for people without a login: investors, co-producers or a GM. For each link you choose the sections (summary, line detail, income & recoupment, TTR, box office, spend) and whether to hide people's names. Links can be turned off at any time. Viewers only reach the data through a database function that returns what the link allows; notes, suppliers and the company list are never included.
8. **Export.**
   - **Excel**, with live formulas: Top Sheet, Pre-Production & Running Budget, Recoupment Schedule, Box Office, Spend, Income, Assumptions.
   - **PDF**: a portrait summary, or a landscape version with full detail (Account | Department | Detail | Qty | Rate | X | Total for pre-production and weekly running).

Capitalisation = pre-production + contingency + N weeks of running costs (default 2). Tech/preview and run weeks are paid at weekly running rates.

**Theatre Tax Relief** (estimate): rate × min(UK core, 80% × core), where core is the qualifying pre-production spend. The rate is 40%, or 45% for touring; rates and cap are in Settings. Marketing, admin and finance lines are excluded by default. Per show you can switch the claim on or off, mark the production as touring, and choose whether TTR reduces the amount to recoup. It appears on the overview, the income page, and in the Excel (live formulas) and PDF exports.

VAT is set per show. A VAT-registered show budgets ex VAT; an unregistered one budgets inc VAT. Ticket VAT is a separate switch in income setup.

## Development

```bash
npm install
npm run dev      # uses .env.local (copy from .env.example)
npm test         # calculations, income, master list, company list, and Excel formulas recalculated with HyperFormula
npm run build
```

Stack: Vite + React + TypeScript, Tailwind, `motion` for gestures, TanStack Query, Supabase (Postgres with Row Level Security and email auth), `exceljs` and `jspdf` (lazy-loaded for exports). All tables are prefixed `tb_` and scoped to the signed-in user. Migrations live in `supabase/migrations/`.

The migration `…0300_preprod_running_income.sql` is additive. It keeps the previous version's columns, with a trigger mapping them across, so the live app keeps working until this version is deployed. The old columns (`calc_type`, `qty`, `unit_rate_pence`, `weeks`, `per_diem_*`) can be dropped after that.

### Deploy

`.github/workflows/deploy.yml` publishes to GitHub Pages on every push to `main`.
