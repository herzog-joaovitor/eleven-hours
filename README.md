# Eleven Hours

Plans a week of truck deliveries across Brazil, and shows what a good plan is worth by racing it against the usual one.

![Two maps of Brazil side by side. A new order has come in, and each side answers it with a different truck.](docs/screenshot.png)

Both maps get the same trucks, the same random orders and the same trouble on the road. The left side follows
simple rules of thumb. The right side uses the planner in this repo. When an order comes in, a road closes or a customer runs
late, the clock stops, and each side shows which truck it sends, by which road, and what that costs.

The name comes from the law. A truck driver in Brazil must rest 11 hours a day, in one piece. Where those hours fall
decides whether a truck reaches a gate while it is open, so the planner chooses routes and rests together.

## Results

Over 180 random weeks, with three problems in each one:

|                        | Standard | Eleven Hours |
| ---------------------- | -------- | ------------ |
| Typical cost of a week |          | 20% lower    |
| Trucks used            | 9        | 7.8          |
| Trucks home late       | 2.6      | 1.3          |
| Average delivery       |          | 3.6 h later  |
| Breaks of the rest law | 0        | 0            |

It was cheaper in all 180 weeks, by between 7% and 34%.

**What it gives up.** Orders arrive a few hours later on average, because fewer trucks do the work.

**What the comparison means.** The standard side is a set of simple rules: use the nearest warehouse, give each truck one
direction, then drive to the nearest next stop. It is not the plan of an experienced dispatcher or of another program.
Costs are example rates of R$60 for each truck hour and R$3.50 for each km, and the orders are random.

`npm run benchmark -- 100 180` repeats the test.

## How the planner works

1. **One driver's day** ([`clock.ts`](web/src/planner/clock.ts)). Plays a day forward hour by hour: driving, meals,
   unloading, fuel, waiting at a closed gate, sleep.
2. **One truck** ([`evaluate.ts`](web/src/planner/evaluate.ts)). For a list of stops, tries different departures and
   places to sleep, and keeps the most promising few at each step.
3. **The whole week** ([`planner.ts`](web/src/planner/planner.ts)). Starts from the standard plan. Thousands of times, it
   takes a few nearby orders out and puts each back where the week gets cheapest. Early on it accepts some worse weeks, so
   that it doesn't get stuck. This is known as ruin and recreate with simulated annealing.
4. **A problem on the road** (`plannedAnswer` in the same file). What a truck has already done can't change, so the past is
   frozen and only the rest of the week is planned again.

A separate checker ([`audit.ts`](web/src/planner/audit.ts)) reads finished plans and looks for broken rules. It shares no
logic with the planner. [docs/rest-law.md](docs/rest-law.md) lists each rule, its article in the law, and what is left out.

Planning a week takes under a second in the browser. The work is spread over frames, so the page never freezes.

## Run it

Needs Node 22.

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:5173. Add `?week=3` to the address to get the same week every time.

| Command                | What it does                                      |
| ---------------------- | ------------------------------------------------- |
| `npm test`             | Tests the rest law, the roads and whole weeks     |
| `npm run test:browser` | Plays a week in a real browser, desktop and phone |
| `npm run benchmark`    | Compares both sides over many random weeks        |
| `npm run build`        | Makes the site in `web/dist`                      |

The browser tests need `npx playwright install chromium` once.

## Folders

- `web/src/planner` is the planner. It is plain TypeScript and knows nothing about the screen.
- `web/src/map` draws the two maps with Three.js.
- `web/src/ui` is the React interface, and `web/src/game.ts` runs the clock and connects everything.
- `roads` turns OpenStreetMap into the 107 KB road map the page loads.

## Next

A Java and Spring Boot server with PostgreSQL, to save weeks and plan larger fleets. Today everything runs in the
browser, and there is nothing to host but files.

## Data

Roads © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the
[ODbL](https://opendatacommons.org/licenses/odbl/). State borders are from [IBGE](https://www.ibge.gov.br/).
