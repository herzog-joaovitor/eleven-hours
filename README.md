# Eleven Hours

Plans a week of truck deliveries across Brazil, and shows what a good plan is worth by racing it against the usual one.

![Two maps of Brazil side by side. A new order has come in, and each side answers it with a different truck.](docs/screenshot.png)

Both maps get the same trucks, the same random orders and the same trouble on the road. The left side follows
simple rules of thumb. The right side uses the planner in this repo. When an order comes in, a road closes or a customer runs
late, the clock stops, and each side shows which truck it sends, by which road, and what that costs. The week goes on by
itself after a few seconds, unless you stop the timer to read.

The money on screen is what each side has spent so far, counted as the trucks drive.

The name comes from the law. A truck driver in Brazil must rest 11 hours a day, in one piece. Where those hours fall
decides whether a truck reaches a gate while it is open, so the planner chooses routes and rests together.

## Results

Over 180 random weeks, with four problems in each one:

|                        | Standard | Eleven Hours |
| ---------------------- | -------- | ------------ |
| Typical cost of a week |          | 21% lower    |
| Trucks used            | 9        | 7.9          |
| Trucks home late       | 2.6      | 1.2          |
| Average delivery       |          | 4.5 h later  |
| Breaks of the rest law | 0        | 0            |

It was cheaper in all 180 weeks, by between 6% and 35%.

**What it gives up.** Orders arrive a few hours later on average, because fewer trucks do the work
and some of them leave later in the morning.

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
   frozen and only the rest of the week is planned again. A new order may also go to a truck that is still parked at its
   warehouse.

**Fuel** counts on both sides. A truck fills up at its first rest after 600 km, which takes 20 minutes of paid, working
time. The price of the fuel itself is part of the rate for each km. Where the fuel stations are is not modelled.

**One problem can still cost Eleven Hours more than the standard side**, which happens in about a third of them. Its
trucks are fewer and have less idle time to absorb a delay. It also pays a little extra at times to bring a truck home
by Friday night. The whole week still comes out cheaper.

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
- `server` is the Java server, and `deploy` puts it online.
- `roads` turns OpenStreetMap into the 107 KB road map the page loads.

## The server

`server` is a Java and Spring Boot program with PostgreSQL. It holds the same planner written in Java, with time for a
longer search. Each week is planned once and saved, so the next visitor gets it at once, and the page can say how the
planner has done over every week so far.

The page never waits for it. It always plans the week itself, and takes the server's plan only if that arrives in time,
is cheaper and breaks no rule. The gain is small, because the page's own plan is already close.

Two planners could drift apart, so a [test](server/src/test/java/com/elevenhours/planner/ParityTest.java) checks that both
give the same stops and costs for the same week. After changing a rule, run `npm run parity` in `web`, change the Java
side, and raise `RULES_VERSION` in `RoadMap.java`.

```bash
cd server
docker compose up -d    # PostgreSQL
mvn spring-boot:run     # needs Java 21
```

Then start the page with `VITE_API_URL=http://localhost:8080 npm run dev`.

| Address                 | Answer                                        |
| ----------------------- | --------------------------------------------- |
| `GET /api/weeks/{seed}` | The plan of one week, from 0 to 999999        |
| `GET /api/stats`        | How the planner has done over all saved weeks |
| `GET /actuator/health`  | Whether the server and its database are well  |

Every push to `main` is tested on GitHub, and goes live by itself once the tests pass.
[How it is hosted, tested and updated](deploy/README.md).

## Data

Roads © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the
[ODbL](https://opendatacommons.org/licenses/odbl/). State borders are from [IBGE](https://www.ibge.gov.br/).
