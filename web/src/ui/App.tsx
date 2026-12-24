import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Game } from '../game'
import type { States } from '../map/board'
import { Stage } from '../map/stage'
import type { RoadData } from '../planner/roads'
import { AnswerCard } from './AnswerCard'
import { Header } from './Header'
import { Middle } from './Middle'
import { money } from './format'

interface MapData {
  roads: RoadData
  states: States
}

const load = async <T,>(file: string): Promise<T> => {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`)
  if (!response.ok) throw new Error(`${file}: ${response.status}`)
  return response.json() as Promise<T>
}

export function App() {
  const [data, setData] = useState<MapData | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    Promise.all([load<RoadData>('roads.json'), load<States>('states.json')])
      .then(([roads, states]) => setData({ roads, states }))
      .catch(() => setFailed(true))
  }, [])

  if (failed) return <p className="wait">The maps could not load. Reload the page to try again.</p>
  if (!data) return <p className="wait">Loading the maps</p>
  return <RaceView data={data} />
}

const firstWeek = () => Number(new URLSearchParams(location.search).get('week')) || 3
const wantsStillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const canDraw3D = () => document.createElement('canvas').getContext('webgl2') !== null

function RaceView({ data }: { data: MapData }) {
  const [still] = useState(wantsStillness)
  const game = useMemo(() => new Game(data.roads, firstWeek(), still), [data, still])
  const view = useSyncExternalStore(game.subscribe, game.getView)
  const container = useRef<HTMLDivElement>(null)
  const standardMap = useRef<HTMLDivElement>(null)
  const plannedMap = useRef<HTMLDivElement>(null)
  const [has3D] = useState(canDraw3D)

  useEffect(() => {
    if (!has3D) return
    // A canvas can't be used again once its graphics context is gone, so each run gets its own.
    const canvas = document.createElement('canvas')
    container.current!.prepend(canvas)
    const maps = [standardMap.current!, plannedMap.current!]
    const stage = new Stage(container.current!, canvas, maps, data.roads, data.states, still)
    const detach = game.attach(stage)
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('test'))
      Object.assign(window, { game })
    return () => {
      detach()
      stage.dispose()
      canvas.remove()
    }
  }, [data, game, still, has3D])

  if (!has3D)
    return (
      <p className="wait">
        The 3D maps could not start here. Try a browser with 3D graphics (WebGL) turned on.
      </p>
    )

  return (
    <div className="app" ref={container}>
      <Header view={view} game={game} />
      <main>
        <section className="side standard">
          <h2>
            Standard planning <span>{money(view.summaries[0].cost)}</span>
          </h2>
          <div className="map" ref={standardMap} />
          <AnswerCard side={0} view={view} nameOf={game.nameOf} />
        </section>
        <Middle view={view} game={game} />
        <section className="side planned">
          <h2>
            Eleven Hours <span>{money(view.summaries[1].cost)}</span>
          </h2>
          <div className="map" ref={plannedMap} />
          <AnswerCard side={1} view={view} nameOf={game.nameOf} />
        </section>
      </main>
    </div>
  )
}
