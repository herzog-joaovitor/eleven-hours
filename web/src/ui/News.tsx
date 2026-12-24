import type { Event, Game, View } from '../game'
import { HOME_BY } from '../planner/rules'
import type { ProblemKind } from '../planner/types'
import { dayAndTime, money } from './format'

const NOTHING: Record<ProblemKind, string> = {
  order: 'Every town already has an order.',
  road: 'No open road ahead is shared by both sides right now. Try again a little later.',
  customer: 'No customer is still waiting on both sides right now.',
}

export function News({ view, game }: { view: View; game: Game }) {
  const { title, text, verdict } = content(view, game.nameOf)
  return (
    <div className={view.holding ? 'news on' : 'news'} aria-live="polite">
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {verdict && <p className="verdict">{verdict}</p>}
      {view.holding && (
        <div className="hold">
          <button className="timer" onClick={() => game.toggleTimer()}>
            {view.timerStopped ? 'Restart timer' : 'Stop timer'}
          </button>
          <button className="continue" onClick={() => game.carryOn()}>
            Continue
            {!view.timerStopped && <i style={{ width: `${view.held * 100}%` }} />}
          </button>
        </div>
      )}
    </div>
  )
}

function content(
  view: View,
  nameOf: (place: number) => string,
): { title: string; text?: string; verdict?: string } {
  if (view.notice) return { title: 'Nothing to disturb', text: NOTHING[view.notice] }
  if (view.phase === 'planning')
    return {
      title: `${view.orders} random orders`,
      text: 'Both sides get the same orders and the same 9 trucks. Now they plan the week.',
    }
  if (view.phase === 'finished') {
    const average = view.results.reduce((a, b) => a + b, 0) / view.results.length
    return {
      title: 'Every truck is home',
      text:
        view.results.length > 1
          ? `You have run ${view.results.length} weeks. On average, Eleven Hours was ${Math.round(average * 100)}% cheaper.`
          : 'Run another random week to see if the result holds.',
    }
  }
  if (view.event) {
    const { title, text } = describe(view.event, nameOf)
    return { title, text: view.holding ? text : undefined, verdict: judge(view.event) }
  }
  const saved = view.summaries[0].cost - view.summaries[1].cost
  return {
    title: 'Both plans are ready',
    text: `Before anything goes wrong, Eleven Hours is ${money(saved)} cheaper.`,
  }
}

function describe({ problem, near }: Event, nameOf: (place: number) => string) {
  const now = `${dayAndTime(problem.time)}.`
  switch (problem.kind) {
    case 'order':
      return {
        title: `New order from ${nameOf(problem.place)}`,
        text: `${now} Most trucks are already on the road and carry spare stock. Who should go?`,
      }
    case 'customer':
      return {
        title: `${nameOf(problem.place)} is closed until ${dayAndTime(problem.opensFrom)}`,
        text: `${now} The customer cannot receive goods before then. Wait, or change the order?`,
      }
    case 'road':
      return {
        title: `Road closed near ${near}`,
        text: `${now} Both sides have a truck that needs this road. It stays closed all week.`,
      }
  }
}

/** Says who handled it better, also when it was the standard side. */
function judge({ sides }: Event): string {
  const [standard, planned] = sides.map((side) => side.answer)
  const less = Math.round(standard.extraCost) - Math.round(planned.extraCost)
  if (less > 0) return `Eleven Hours handles it for ${money(less)} less.`
  if (less === 0) return 'Both answers cost the same this time.'
  const moreLate = sides.map(
    ({ before, answer }) =>
      answer.trucks.filter((t) => answer.trips[t].end > HOME_BY && before[t].end <= HOME_BY).length,
  )
  const but = moreLate[0] > moreLate[1] ? ', but it brings another truck home late' : ''
  return `The standard answer is ${money(-less)} cheaper this time${but}.`
}
