import type { Game, View } from '../game'
import type { ProblemKind } from '../planner/types'
import { dayAndTime } from './format'

const FROM = 5
const TO = 132
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const SIGNS: Record<ProblemKind, string> = { order: '+', road: '×', customer: '!' }
const NAMES: Record<ProblemKind, string> = {
  order: 'New order',
  road: 'Closed road',
  customer: 'Late customer',
}

const across = (time: number) =>
  `${Math.min(100, Math.max(0, ((time - FROM) / (TO - FROM)) * 100))}%`

export function Header({ view, game }: { view: View; game: Game }) {
  const newWeek = () => game.startWeek(Math.floor(Math.random() * 1e6))
  return (
    <header>
      <h1>Eleven Hours</h1>
      <div className="clock">{dayAndTime(view.time)}</div>
      <div className="bar">
        <i />
        <u style={{ width: across(view.time) }} />
        {DAYS.map((day, i) => (
          <span key={day} style={{ left: `calc(${across(Math.max(FROM, i * 24))} + 7px)` }}>
            {day}
          </span>
        ))}
        {view.events.map(({ kind, time }) => (
          <b
            key={time}
            style={{ left: across(time) }}
            title={`${NAMES[kind]}, ${dayAndTime(time)}`}
          >
            {SIGNS[kind]}
          </b>
        ))}
      </div>
      <button
        className="play"
        disabled={view.phase !== 'driving'}
        onClick={() => game.togglePlay()}
      >
        {view.playing && !view.holding ? 'Pause' : 'Play'}
      </button>
      <button aria-label={`Speed ${view.speed}`} onClick={() => game.nextSpeed()}>
        {view.speed === 0.5 ? '½×' : `${view.speed}×`}
      </button>
      <button className="again" onClick={newWeek}>
        New<span> random</span> week
      </button>
    </header>
  )
}
