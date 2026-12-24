import { useEffect, useState } from 'react'
import type { Game, View } from '../game'
import type { Summary } from '../planner/summary'
import type { ProblemKind } from '../planner/types'
import { serverStats } from '../server'
import type { ServerStats } from '../server'
import { dayAndTime, money, number } from './format'
import { News } from './News'

const ROWS: { label: string; value: (s: Summary) => number; show: (n: number) => string }[] = [
  { label: 'Cost', value: (s) => s.cost, show: money },
  { label: 'Truck hours', value: (s) => s.truckHours, show: number },
  { label: 'Distance', value: (s) => s.km, show: (n) => `${number(n)} km` },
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

function Saved({ view }: { view: View }) {
  const [standard, planned] = view.summaries
  const saved = standard.cost - planned.cost
  const verb = saved < 0 ? 'costs more' : view.phase === 'finished' ? 'saved' : 'saves'
  return (
    <div className="saved">
      <span>Eleven Hours {verb}</span>
      <strong>{money(Math.abs(saved))}</strong>
      <span>{saved > 0 && `${Math.round((saved / standard.cost) * 100)}% of the week's cost`}</span>
    </div>
  )
}

function Scoreboard({ view }: { view: View }) {
  const [standard, planned] = view.summaries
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
        {ROWS.map(({ label, value, show }) => {
          const [a, b] = [value(standard), value(planned)]
          const differ = show(a) !== show(b)
          return (
            <tr key={label}>
              <td className={differ && a < b ? 'win' : ''}>{show(a)}</td>
              <th scope="row">{label}</th>
              <td className={differ && b < a ? 'win' : ''}>{show(b)}</td>
            </tr>
          )
        })}
        <tr>
          <td>{`${view.delivered[0]} of ${view.orders}`}</td>
          <th scope="row">Delivered</th>
          <td>{`${view.delivered[1]} of ${view.orders}`}</td>
        </tr>
      </tbody>
    </table>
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
        In 180 random test weeks, Eleven Hours was cheaper every time. The typical saving was 20%.
        The price is speed: the average order arrived about 4 hours later, because Eleven Hours uses
        fewer trucks.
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
