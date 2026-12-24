import type { Stage } from './map/stage'
import { Race } from './planner/race'
import type { RoadData } from './planner/roads'
import { progressAt, summarise } from './planner/summary'
import type { Progress, Summary } from './planner/summary'
import type { Answer, Place, Problem, ProblemKind, Trip } from './planner/types'
import { SCHEDULE } from './planner/week'
import { serverPlan } from './server'

export type Phase = 'planning' | 'driving' | 'finished'

/** A problem, what each side was going to do, and what it does now. */
export interface Event {
  problem: Problem
  /** Standard planning first, then the planner. */
  sides: [SideChange, SideChange]
  /** Name of the town nearest to a closed road. */
  near: string
}

export interface SideChange {
  before: Trip[]
  answer: Answer
}

/** Everything the page shows. It is replaced, never changed, so React can compare it. */
export interface View {
  phase: Phase
  time: number
  playing: boolean
  speed: number
  /** The problem on screen, while the week is on hold. */
  holding: boolean
  /** From 0 to 1, how much of the hold is over. */
  held: number
  /** Whether the visitor stopped the timer, so the hold lasts until they continue. */
  timerStopped: boolean
  event: Event | null
  events: Problem[]
  /** The whole week as it is planned now. */
  summaries: [Summary, Summary]
  /** What has happened up to now. */
  progress: [Progress, Progress]
  orders: number
  tripsTried: number
  /** Savings of the weeks finished since the page was opened. */
  results: number[]
  notice: ProblemKind | null
}

const START = 5
const END = 144
const HOURS_PER_SECOND = 1.7
const HOLD_SECONDS = 14
const PLANNING_MS = 4200
const FRAME_BUDGET_MS = 10
export const SPEEDS = [1, 3, 0.5]

/** Runs one week after another: the clock, the problems and what the page shows. */
export class Game {
  private race!: Race
  private planning: ReturnType<Race['plan']> | null = null
  private planStart = 0
  private planDone = 0
  /** The server's plan for this week, if it arrived while the page was still planning. */
  private fromServer: Place[][] | null = null
  private pending: { kind: ProblemKind; time: number }[] = []
  private stage: Stage | null = null
  private view!: View
  private readonly listeners = new Set<() => void>()
  private frame = 0
  private last = 0
  private lastShown = 0
  private time = START
  private hold = 0
  private autoStart = 0

  constructor(
    private readonly data: RoadData,
    seed: number,
    private readonly still: boolean,
  ) {
    this.startWeek(seed)
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getView = (): View => this.view

  nameOf = (place: number): string => this.data.places[place][0]

  /** Connects the 3D stage and starts the clock. Returns a function that undoes both. */
  attach(stage: Stage): () => void {
    this.stage = stage
    this.planStart = this.last = performance.now()
    this.resetStage()
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick)
      this.step(now)
    }
    this.frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(this.frame)
      clearTimeout(this.autoStart)
      this.stage = null
    }
  }

  startWeek(seed: number): void {
    clearTimeout(this.autoStart)
    this.race = new Race(this.data, seed)
    this.planning = this.race.plan()
    this.fromServer = null
    const { race } = this
    void serverPlan(seed).then((stops) => {
      if (this.race === race) this.fromServer = stops
    })
    this.planStart = performance.now()
    this.planDone = 0
    this.pending = SCHEDULE.slice()
    this.time = START
    this.hold = 0
    this.view = {
      phase: 'planning',
      time: START,
      playing: false,
      speed: this.view?.speed ?? 1,
      holding: false,
      held: 0,
      timerStopped: false,
      event: null,
      events: [],
      summaries: this.summaries(),
      progress: this.progress(),
      orders: this.race.week.world.orders.length,
      tripsTried: 0,
      results: this.view?.results ?? [],
      notice: null,
    }
    this.resetStage()
    this.emit()
  }

  togglePlay(): void {
    if (this.view.holding) this.carryOn()
    else if (this.view.phase === 'driving') this.show({ playing: !this.view.playing })
  }

  nextSpeed(): void {
    this.show({ speed: SPEEDS[(SPEEDS.indexOf(this.view.speed) + 1) % SPEEDS.length] })
  }

  /** Causes a problem now. Says so when nothing suitable can go wrong at this hour. */
  disturb(kind: ProblemKind): void {
    if (this.view.phase !== 'driving' || this.view.holding) return
    const before: [Trip[], Trip[]] = [this.race.standard, this.race.planned]
    const result = this.race.disturb(kind, this.time)
    if (!result) {
      this.show({ notice: kind })
      return
    }
    const { problem, standard, planned } = result
    const near = problem.kind === 'road' ? (this.stage?.townNear(problem.road) ?? '') : ''
    const sides: Event['sides'] = [
      { before: before[0], answer: standard },
      { before: before[1], answer: planned },
    ]
    this.hold = HOLD_SECONDS
    this.stage?.showProblem(problem, sides)
    this.show({
      event: { problem, sides, near },
      events: [...this.view.events, problem],
      holding: true,
      held: 0,
      timerStopped: false,
      notice: null,
      summaries: this.summaries(),
      progress: this.progress(),
      orders: this.race.week.world.orders.length,
    })
  }

  /** Stops the timer of a problem, to read it in peace, or lets it run again. */
  toggleTimer(): void {
    if (this.view.holding) this.show({ timerStopped: !this.view.timerStopped })
  }

  carryOn(): void {
    if (!this.view.holding) return
    this.hold = 0
    this.stage?.hideProblem()
    this.show({ holding: false, playing: true })
  }

  /** Jumps ahead. Only for tests, which can't wait for a whole week. */
  jump(time: number): void {
    this.time = time
    this.pending = this.pending.filter((next) => next.time > time)
    this.show({ time, progress: this.progress() })
    this.stage?.redraw()
  }

  private step(now: number): void {
    const seconds = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    const { phase, holding, playing, speed } = this.view
    if (phase === 'planning') this.keepPlanning(now)
    else if (holding) {
      if (!this.view.timerStopped) this.hold -= seconds
      if (this.hold <= 0) this.carryOn()
    } else if (playing) {
      this.time += seconds * HOURS_PER_SECOND * speed
      this.meetProblems()
      if (this.isOver()) this.finish()
      this.stage?.redraw()
    }
    if (now - this.lastShown > 100 && (playing || holding)) {
      this.lastShown = now
      this.show({
        time: this.time,
        progress: this.progress(this.view.phase === 'finished' ? Infinity : this.time),
        held: this.view.holding ? 1 - this.hold / HOLD_SECONDS : 0,
      })
    }
    const light = { planning: 12, driving: this.time, finished: 132 }[this.view.phase]
    this.stage?.render(this.time, light, seconds)
  }

  private meetProblems(): void {
    const [next] = this.pending
    if (!next || this.time < next.time) return
    this.time = next.time
    this.pending.shift()
    this.disturb(next.kind)
    if (this.view.notice) this.show({ notice: null })
  }

  /** Spreads the search over a few seconds, a short slice in each frame, so the page stays smooth. */
  private keepPlanning(now: number): void {
    const target = this.still ? 1 : (now - this.planStart - 900) / PLANNING_MS
    const deadline = performance.now() + (this.still ? Infinity : FRAME_BUDGET_MS)
    let tripsTried = this.view.tripsTried
    const shown = this.race.planned
    while (this.planning && this.planDone < target && performance.now() < deadline) {
      const step = this.planning.next()
      if (step.done) this.planning = null
      else {
        this.planDone = step.value.done
        tripsTried = step.value.tripsTried
      }
    }
    const ready = !this.planning || this.planDone >= 1
    if (ready && this.fromServer) this.race.adopt(this.fromServer)
    if (this.race.planned !== shown) this.stage?.setTrips(1, this.race.planned)
    if (ready) {
      this.show({ phase: 'driving', tripsTried, summaries: this.summaries() })
      if (!this.still)
        this.autoStart = window.setTimeout(() => {
          if (this.time === START && this.view.phase === 'driving') this.show({ playing: true })
        }, 1800)
    } else if (tripsTried !== this.view.tripsTried)
      this.show({ tripsTried, summaries: this.summaries() })
  }

  private isOver(): boolean {
    const trips = [...this.race.standard, ...this.race.planned]
    return this.time > END || (!this.pending.length && trips.every((trip) => trip.end < this.time))
  }

  private finish(): void {
    const [standard, planned] = this.summaries()
    this.show({
      phase: 'finished',
      playing: false,
      time: this.time,
      progress: this.progress(Infinity),
      event: null,
      results: [...this.view.results, 1 - planned.cost / standard.cost],
    })
  }

  private resetStage(): void {
    this.stage?.reset(this.race.week.world.orders)
    this.stage?.setTrips(0, this.race.standard)
    this.stage?.setTrips(1, this.race.planned)
  }

  private summaries(): [Summary, Summary] {
    return [summarise(this.race.standard), summarise(this.race.planned)]
  }

  private progress(time = this.time): [Progress, Progress] {
    return [progressAt(this.race.standard, time), progressAt(this.race.planned, time)]
  }

  private show(change: Partial<View>): void {
    this.view = { ...this.view, ...change }
    this.emit()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}
