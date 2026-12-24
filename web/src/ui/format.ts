const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** "Tue 10:00" */
export function dayAndTime(time: number): string {
  const minutes = Math.round(time * 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = DAYS[Math.floor(minutes / 1440) % 7]
  return `${day} ${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`
}

export const number = (value: number) => Math.round(value).toLocaleString('en-US')
export const money = (value: number) => `R$ ${number(value)}`

export const duration = (hours: number) =>
  hours < 1 ? `${Math.max(1, Math.round(hours * 60))} min` : `${Math.round(hours)} h`

export const list = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
