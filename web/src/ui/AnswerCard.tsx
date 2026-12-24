import type { ReactNode } from 'react'
import type { SideChange, View } from '../game'
import { truckColor, truckInk } from '../map/colors'
import { HOME_BY } from '../planner/rules'
import { stopsAfter } from '../planner/trip'
import type { Problem } from '../planner/types'
import { dayAndTime, duration, list, money, number } from './format'

type NameOf = (place: number) => string

const MOST_TRUCKS_SHOWN = 2

/** Under each map: how that side plans, and how it deals with a problem. */
export function AnswerCard({ side, view, nameOf }: { side: 0 | 1; view: View; nameOf: NameOf }) {
  return (
    <div className="answer" aria-live="polite">
      {view.event ? (
        <Change
          change={view.event.sides[side]}
          problem={view.event.problem}
          planned={side === 1}
          nameOf={nameOf}
        />
      ) : (
        <p>{intro(side, view)}</p>
      )}
    </div>
  )
}

function intro(side: 0 | 1, view: View): string {
  if (side === 0)
    return 'Each order goes to its nearest warehouse. Each truck covers one direction and drives to the nearest next stop.'
  return view.phase === 'planning'
    ? 'Moving orders between trucks and keeping what makes the week cheaper.'
    : `Worked out ${number(view.tripsTried)} different trips and kept the cheapest week. Drivers sleep where it costs the least time.`
}

function Plate({ truck }: { truck: number }) {
  return (
    <span className="plate" style={{ background: truckColor(truck), color: truckInk(truck) }}>
      Truck {truck + 1}
    </span>
  )
}

interface ChangeProps {
  change: SideChange
  problem: Problem
  planned: boolean
  nameOf: NameOf
}

function Change({ change, problem, planned, nameOf }: ChangeProps) {
  const { answer, before } = change
  const trucks = answer.trucks.slice(0, MOST_TRUCKS_SHOWN)
  if (!trucks.length)
    return (
      <p>
        {problem.kind === 'order'
          ? 'No truck has room for it.'
          : 'No truck on this side is affected.'}
      </p>
    )
  const others = answer.options.slice(1, 3)
  return (
    <>
      {trucks.map((truck) => (
        <p key={truck}>
          <Plate truck={truck} /> {explain({ change, problem, planned, nameOf }, truck)}
        </p>
      ))}
      <p className="result">
        <strong>{extra(answer.extraCost)}</strong>
        {trucks.map((truck) => {
          const { end } = answer.trips[truck]
          const late = end > HOME_BY
          return (
            <span key={truck} className={late ? 'late' : 'on-time'}>
              {trucks.length > 1 ? `Truck ${truck + 1} home` : 'Home'} {dayAndTime(end)}
              {late ? `, ${duration(end - HOME_BY)} late` : ', on time'}
            </span>
          )
        })}
      </p>
      {Math.round(answer.extraCost) < 0 && <p className="detail">{whyCheaper(before, answer)}</p>}
      {answer.plansChecked > 20 && (
        <p className="detail">
          <span>Checked {number(answer.plansChecked)} plans.</span>
          {others.map((option) => (
            <span key={option.truck}>
              Truck {option.truck + 1}: {extra(option.extraCost)}
              {option.late && ', late'}
            </span>
          ))}
        </p>
      )}
    </>
  )
}

function extra(cost: number): string {
  const rounded = Math.round(cost)
  if (rounded === 0) return 'No extra cost'
  return rounded > 0 ? `+ ${money(rounded)}` : `− ${money(-rounded)}`
}

function explain({ change, problem, planned, nameOf }: ChangeProps, truck: number): ReactNode {
  const { before, answer } = change
  const oldStops = stopsAfter(before[truck], problem.time)
  const stops = stopsAfter(answer.trips[truck], problem.time)
  const later = answer.trips[truck].end - before[truck].end

  if (problem.kind === 'order') {
    const name = nameOf(problem.place)
    if (!planned) {
      const then = stops.length > 1 ? ' and then carries on with its list' : ''
      return `is the closest, so it goes to ${name} next${then}.`
    }
    if (!before[truck].stops.length) {
      const { warehouse, start } = answer.trips[truck]
      return `was parked in ${nameOf(warehouse)}. It leaves ${dayAndTime(start)} and goes to ${name}.`
    }
    const i = stops.indexOf(problem.place)
    const where =
      stops.length === 1
        ? 'on its way home'
        : i === 0
          ? `first, then ${nameOf(stops[1])}`
          : i === stops.length - 1
            ? `last, after ${nameOf(stops[i - 1])}`
            : `between ${nameOf(stops[i - 1])} and ${nameOf(stops[i + 1])}`
    const others = stops.filter((stop) => stop !== problem.place)
    const reordered =
      others.join() === oldStops.join() ? '' : ', and visits its other stops in a new order'
    return `takes it ${where}${reordered}.`
  }

  if (stops.join() !== oldStops.join()) {
    const why = problem.kind === 'customer' ? ', to drive instead of wait' : ''
    return `changes its order to ${list(stops.map(nameOf))}${why}.`
  }
  if (problem.kind === 'road')
    return planned
      ? 'keeps its stops, because the quickest way round is still best.'
      : 'keeps its stops and takes the quickest way round.'
  if (later > 0.5) return 'keeps its order and waits.'
  if (planned && later < -0.5) return 'keeps its order and moves its sleep.'
  return 'keeps its order and was coming later anyway.'
}

function whyCheaper(before: SideChange['before'], { trucks, trips }: SideChange['answer']): string {
  const change = (value: 'end' | 'km') =>
    trucks.reduce((sum, truck) => sum + trips[truck][value] - before[truck][value], 0)
  const hours = change('end')
  return hours < -0.1
    ? `The new times save ${duration(-hours)}, so the trip now costs less than planned.`
    : `The new way is ${number(-change('km'))} km shorter but slower, so it costs a little less.`
}
