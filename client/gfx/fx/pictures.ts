/** The sheets effects are cut from. They load with the map and are squeezed on the graphics card behind the loading screen. */
import { press } from '../squeeze.ts'

const sheet = (file: string, color = false) => press.take(`/fx/${file}`, color ? 'colour' : 'data', { flip: false, repeat: false })
let all: ReturnType<typeof make> | undefined
const make = () => ({
  matter: { uBlastA: { value: sheet('blast_a.avif') }, uBlastB: { value: sheet('blast_b.avif') }, uSmokeA: { value: sheet('smoke_a.avif') }, uSmokeB: { value: sheet('smoke_b.avif') }, uWet: { value: sheet('wet.webp') } },
  light: { uSpark: { value: sheet('spark.webp') } }, marks: [sheet('marks_a.webp', true), sheet('marks_b.webp')] as const,
})
export const pictures = () => (all ??= make())
/** Done when all of them are on the card. */
export async function picturesReady() { const p = pictures(); await Promise.all([...Object.values(p.matter), ...Object.values(p.light)].map(u => press.here(u.value)).concat(p.marks.map(t => press.here(t)))) }
