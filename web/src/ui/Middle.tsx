import { useEffect, useState } from 'react'
import type { Game, View } from '../game'
import type { Progress, Summary } from '../planner/summary'
import type { ProblemKind } from '../planner/types'
import { serverStats } from '../server'
import type { ServerStats } from '../server'
import { dayAndTime, money, number } from './format'
import { News } from './News'

interface Row<T> {
  label: string
  value: (side: T) => number
  show: (n: number) => string
}

const SO_FAR: Row<Progress>[] = [
  { label: 'Spent', value: (p) => p.cost, show: money },
  { label: 'Truck hours', value: (p) => p.truckHours, show: number },
  { label: 'Distance', value: (p) => p.km, show: (n) => `${number(n)} km` },
]

const WHOLE_WEEK: Row<Summary>[] = [
  { label: 'Cost', value: (s) => s.cost, show: money },
  { label: 'Late trucks', value: (s) => s.lateTrucks, show: number },
  { label: 'Trucks used', value: (s) => s.trucksUsed, show: number },
  { label: 'Average delivery', value: (s) => s.averageDelivery, show: dayAndTime },
]

const CAUSES: [ProblemKind, string][] = [
  ['order', 'New order'],
  ['road', 'Closed road'],
  ['customer', 'Late customer'],
]

export function Middle({ view, game }: { view: View; game: Game }) {
  const canDisturb = view.phase === 'driving' && !view.holding && view.time >= 9
  return (
    <div className="middle">
      <Saved view={view} />
      <Scoreboard view={view} />
      <News view={view} game={game} />
      <div className="causes">
        <p>Cause a problem now</p>
        {CAUSES.map(([kind, label]) => (
          <button key={kind} disabled={!canDisturb} onClick={() => game.disturb(kind)}>
            {label}
          </button>
        ))}
      </div>
      <Fairness />
    </div>
  )
}

/** The money both sides have really spent up to now, and where the week is heading. */
function Saved({ view }: { view: View }) {
  const finished = view.phase === 'finished'
  const [standard, planned] = view.progress
  const saved = Math.round(standard.cost) - Math.round(planned.cost)
  const verb = saved < 0 ? 'spent' : 'saved'
  const share = Math.round((saved / standard.cost) * 100)
  return (
    <div className="saved">
      <span>
        Eleven Hours {finished ? verb : `has ${verb}`}
        {saved < 0 && ' an extra'}
      </span>
      <strong>{money(Math.abs(saved))}</strong>
      <span>{finished ? saved > 0 && `${share}% of the week's cost` : forecast(view)}</span>
    </div>
  )
}

function forecast({ summaries: [standard, planned] }: View): string {
  const saving = standard.cost - planned.cost
  return `On course to ${saving < 0 ? 'cost' : 'save'} ${money(Math.abs(saving))}${saving < 0 ? ' more' : ''}`
}

function Scoreboard({ view }: { view: View }) {
  const { progress, summaries, orders } = view
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Standard</th>
          <td />
          <th scope="col">Eleven Hours</th>
        </tr>
      </thead>
      <tbody>
        <Group>So far</Group>
        {SO_FAR.map((row) => (
          // Less spent so far can just mean less done so far, so no side wins these rows yet.
          <Compare key={row.label} row={row} sides={progress} judged={view.phase === 'finished'} />
        ))}
        <tr>
          <td>{`${progress[0].delivered} of ${orders}`}</td>
          <th scope="row">Delivered</th>
          <td>{`${progress[1].delivered} of ${orders}`}</td>
        </tr>
      </tbody>
      <tbody>
        <Group>Whole week, as planned now</Group>
        {WHOLE_WEEK.map((row) => (
          <Compare key={row.label} row={row} sides={summaries} judged />
        ))}
      </tbody>
    </table>
  )
}

function Group({ children }: { children: string }) {
  return (
    <tr className="group">
      <th scope="rowgroup" colSpan={3}>
        {children}
      </th>
    </tr>
  )
}

interface CompareProps<T> {
  row: Row<T>
  sides: [T, T]
  /** Whether to mark the lower side as the better one. */
  judged: boolean
}

function Compare<T>({ row: { label, value, show }, sides, judged }: CompareProps<T>) {
  const [a, b] = sides.map(value)
  const differ = judged && show(a) !== show(b)
  return (
    <tr>
      <td className={differ && a < b ? 'win' : ''}>{show(a)}</td>
      <th scope="row">{label}</th>
      <td className={differ && b < a ? 'win' : ''}>{show(b)}</td>
    </tr>
  )
}

/** Fewer than this say little. */
const ENOUGH_WEEKS = 20

function Fairness() {
  const [stats, setStats] = useState<ServerStats | null>(null)
  useEffect(() => void serverStats().then(setStats), [])
  return (
    <details>
      <summary>Is this a fair test?</summary>
      <p>
        Both sides get the same trucks, orders and problems, hear of each problem at the same
        moment, and obey the same rest law.
      </p>
      <p>
        The standard side uses the nearest warehouse, gives each truck one direction, and drives to
        the nearest next stop.
      </p>
      <p>
        In 180 random test weeks, Eleven Hours was cheaper every time. The typical saving was 21%.
        The price is speed: the average order arrived 4 to 5 hours later, because Eleven Hours uses
        fewer trucks and some of them leave later.
      </p>
      {stats && stats.weeks >= ENOUGH_WEEKS && (
        <p>
          The server has now planned {stats.weeks.toLocaleString('en')} weeks for visitors, before
          any problem comes up. Eleven Hours was cheaper in {stats.cheaper.toLocaleString('en')} of
          them, typically by {Math.round(stats.typicalSaving * 100)}%.
        </p>
      )}
      <p>
        Costs are example rates: R$60 for each truck hour and R$3.50 for each km. Orders are random.
        Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.
      </p>
    </details>
  )
}
