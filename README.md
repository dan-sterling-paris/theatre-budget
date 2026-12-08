# Theatre Budget

A mobile-first theatre budgeting app. You build a show's budget by **swiping through cards**, one budget line at a time, instead of filling in a spreadsheet.

## How it works

1. **Master list.** Upload a CSV of every budget line you might ever need (Master list → Upload CSV). Uploading again **merges** changes or **replaces** the list. Lines missing from the new file are archived, not deleted.
2. **New show.** A short swipeable wizard covers title, scale, venue, dates, VAT status, contingency and the company list.
3. **Company list.** Type one person per line: `Cast: Tom Hale - Actor`. Each person becomes their own people-cost card in that department. A matching generic master line (e.g. `Cast › Actors`) is automatically marked "not needed", so it isn't counted twice.
4. **Build.** Every line is a card:
   - Swipe **right / Budget it** to enter its cost: a lump sum, quantity × rate, or people (weekly fee × weeks, plus holiday pay, employer's NI, pension and per diems).
   - Swipe **left / Not needed** to skip it.
   - Swipe **up / Later** to park it until the end.
   - Undo is in the header. Progress saves as you go.
5. **Track.** Tap **+** anywhere to log spend against a line. The overview shows remaining budget by department.

VAT is set per show. A VAT-registered show budgets and tracks ex VAT; an unregistered show budgets and tracks inc VAT.

### Master list CSV columns

| column | required | notes |
|---|---|---|
| `department` | ✓ | |
| `name` | ✓ | |
| `code` | | Used to match lines on re-upload; otherwise department + name is used. |
| `calc_type` | | `fixed` (default), `qty_rate` or `people` |
| `unit` | | e.g. `week`, `item` |
| `vat_rate` | | Defaults to 20, or 0 for `people` |
| `cashflow_phase` | | For the upcoming cash-flow view |
| `notes` | | Shown on the card |

## Development

```bash
npm install
npm run dev      # uses .env.local (copy from .env.example)
npm test         # calculation, CSV and company-list unit tests
npm run build
```

Stack: Vite + React + TypeScript, Tailwind, `motion` for gestures, TanStack Query, Supabase (Postgres with Row Level Security and email auth). All tables are prefixed `tb_` and every row is scoped to the signed-in user. Migrations live in `supabase/migrations/`.

### Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`. In the repo settings, set Pages → Source to **GitHub Actions**. Also add the Pages URL to Supabase → Authentication → URL Configuration → Redirect URLs, so sign-in links return to the app.

## Roadmap

- Phase 2: performance schedule, box office, venue deal, royalties, break-even
- Phase 3: cash flow, budget versions and scenario comparison, investor recoupment
- Phase 4: dashboard charts, Excel export with formulas, PDF summary
