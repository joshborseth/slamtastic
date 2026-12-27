/** Our two factions' emblems and every player's patch: flat shapes on a 100 by 100 sheet, drawn sharp at any size. */

type Shade = 'a' | 'A' | 'b' | 'B' | 'k' | 'w' | 'W'
/** What to fill, the outline, and then: 1 for the same again mirrored, -1 for mirrored and in shade, or `r` to turn it about the middle. */
export type Layer = readonly [Shade, string, (1 | -1 | { r: number; m?: 1 | -1 })?]
export type Emblem = { name: string; colours: readonly [string, string, string, string]; layers: readonly Layer[] }

export const at = (cx: number, cy: number, r: number, deg: number) => { const t = ((deg - 90) * Math.PI) / 180; return `${(cx + Math.cos(t) * r).toFixed(2)} ${(cy + Math.sin(t) * r).toFixed(2)}` }
/** Part of a ring, from one angle to another. Zero is up. */
export const ring = (r0: number, r1: number, from = 0, to = 360, cx = 50, cy = 50) => {
  if (to - from >= 360) return `M${at(cx, cy, r1, 0)}A${r1} ${r1} 0 1 1 ${at(cx, cy, r1, 180)}A${r1} ${r1} 0 1 1 ${at(cx, cy, r1, 0)}ZM${at(cx, cy, r0, 0)}A${r0} ${r0} 0 1 0 ${at(cx, cy, r0, 180)}A${r0} ${r0} 0 1 0 ${at(cx, cy, r0, 0)}Z`
  const big = to - from > 180 ? 1 : 0
  return `M${at(cx, cy, r1, from)}A${r1} ${r1} 0 ${big} 1 ${at(cx, cy, r1, to)}L${at(cx, cy, r0, to)}A${r0} ${r0} 0 ${big} 0 ${at(cx, cy, r0, from)}Z`
}
export const disc = (r: number, cx = 50, cy = 50) => `M${cx - r} ${cy}a${r} ${r} 0 1 1 ${r * 2} 0a${r} ${r} 0 1 1 ${-r * 2} 0Z`
/** One half of each ray of a star, so the two halves can be lit apart. */
const rays = (n: number, r0: number, r1: number, side: 0 | 1, turn = 0, cx = 50, cy = 50) => Array.from({ length: n }, (_, i) => { const d = turn + (360 / n) * i, half = (side ? 180 : -180) / n; return `M${cx} ${cy}L${at(cx, cy, r1, d)}L${at(cx, cy, r0, d + half)}Z` }).join('')
export const star = (n: number, r0: number, r1: number, cx = 50, cy = 50, turn = 0) => 'M' + Array.from({ length: n * 2 }, (_, i) => at(cx, cy, i % 2 ? r0 : r1, turn + (180 / n) * i)).join('L') + 'Z'
const bars = (list: readonly (readonly [number, number, number, number])[]) => list.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}Z`).join('')

const SHIELD = 'M50 4L8 15V48C8 72 26 88 50 97Z'
const BLADE = 'M50 -12L43.6 6V60H50Z', EDGE = 'M50 -12L56.4 6V60H50Z', GRIP = 'M35 60H50V67H37ZM45.4 67H50V94H45.4ZM43 94H50V104H45.6Z'

export const EMBLEMS = {
  vanguard: { name: 'Vanguard', colours: ['#2f9bff', '#d8efff', '#071525', '#ffffff'], layers: [
    ['a', 'M2 14H30L50 62V97L36 78Z', -1], ['k', 'M8 27H14L35 71L32.4 69ZM17 27H23L42 74L39 71.4Z', 1], ['b', 'M50 3L38 21L50 50Z', -1],
  ] },
  redline: { name: 'Redline', colours: ['#ff4a22', '#ffb21f', '#230603', '#ffffff'], layers: [
    ['a', ring(34, 48, 226, 262)], ['a', ring(34, 48, 267, 303)], ['a', ring(34, 48, 308, 344)], ['a', ring(34, 48, 349, 385)], ['b', ring(34, 48, 71, 134)],
    ['w', 'M88 6L58 58L50 50Z'], ['W', 'M88 6L64.5 64L58 58Z'], ['a', 'M50 50L58 58L36 82L22 72Z'], ['A', 'M58 58L64.5 64L36 82Z'],
  ] },

  skull: { name: 'Dead Calm', colours: ['#eae4d6', '#ff3b2f', '#15161a', '#ffffff'], layers: [
    ['a', 'M50 5C27 5 13 20 13 41C13 50 16 56 20 60L21 73L35 77L36 91L50 95Z', -1], ['k', 'M19 43L43 51L42 61L31 66L21 60Z', 1], ['b', 'M26 51L39 55.6L37.6 59L29 58.6Z', 1], ['k', 'M50 61L44.4 73L50 70.6Z', 1], ['k', bars([[42.4, 80, 2.2, 13], [49, 80, 2, 15], [55.4, 80, 2.2, 13]])],
  ] },
  wolf: { name: 'Gray Wolf', colours: ['#7f93ad', '#ffd21f', '#10151d', '#eef4fb'], layers: [
    ['a', 'M50 28L38 23L19 3L14 33L5 54L18 62L27 78L41 92L50 97Z', -1], ['k', 'M22 15L34 27L21 38Z', 1], ['w', 'M7 54L23 57L37 67L43 82L41 91L28 77L19 62Z', -1], ['w', 'M50 33L42 30L38 42L45 56L46 74L50 76Z', -1], ['k', 'M22 43L45 54L43 60L29 56Z', 1], ['b', 'M29 48.6L41 54.4L39.4 57L31 54.4Z', 1], ['k', 'M50 75L40 78L45 88L50 90Z', 1],
  ] },
  hawk: { name: 'Talon', colours: ['#f2ede2', '#ffb01f', '#1a120c', '#ffffff'], layers: [
    ['b', 'M66 20L87 31L97 60L84 51L70 53L60 38Z'], ['B', 'M70 53L84 51L97 60L78 47L62 44Z'], ['a', 'M4 95L10 50L27 21L50 8L72 17L78 28L63 34L72 46L68 54L58 55L64 71L52 66L55 85L41 76L42 96L28 84L20 97Z'], ['A', 'M4 95L10 50L18 36L22 62L34 58L34 76L46 66L41 76L42 96L28 84L20 97Z'], ['k', 'M44 27L74 31L68 40L56 38Z'], ['b', 'M57 31.6L67 33L63 37Z'],
  ] },
  bull: { name: 'Bull Rush', colours: ['#b3261e', '#f1e6cf', '#160908', '#ffb01f'], layers: [
    ['b', 'M30 38C14 38 4 26 6 6C12 18 22 23 36 24Z', -1], ['a', 'M50 20L36 22L26 36L12 40L22 50L30 52L34 74L40 90L50 94Z', -1], ['A', 'M50 24L43 30L46 56L42 72L50 74Z', 1], ['k', 'M29 44L46 53L43 58L33 54Z', 1], ['w', 'M35 48.6L43 53L41.6 55.4L36 53Z', 1], ['k', 'M50 76L40 76L43 84L50 86Z', 1], ['b', ring(5, 8, 96, 264, 50, 85)],
  ] },
  viper: { name: 'Pit Viper', colours: ['#43c463', '#ffe11f', '#07170d', '#f7ffe9'], layers: [
    ['a', 'M50 5L33 9L14 27L9 47L22 64L30 70L38 66L50 67Z', -1], ['A', 'M50 10L43 12L46 30L50 34ZM36 17L24 28L32 36L40 28ZM18 38L15 47L24 57L28 46Z', 1], ['k', 'M19 45L42 52L38 60L27 57Z', 1], ['b', 'M25 48.6L37.6 52.4L35.4 56.6L28.6 55Z', 1], ['k', 'M22 64L30 70L38 66L50 67V96H42L30 84Z', 1], ['w', 'M31 69L38 66.6L36 88Z', 1], ['b', 'M50 72L48 74V88L43 97L50 91Z', 1],
  ] },
  owl: { name: 'Night Watch', colours: ['#5b5fd6', '#ffc21f', '#0d0d24', '#e9e8ff'], layers: [
    ['a', 'M50 18L34 14L10 3L15 28L10 54L20 78L38 92L50 97Z', -1], ['w', 'M50 32L36 24L20 27L17 46L27 62L42 62L50 54Z', -1], ['k', disc(12, 33, 44), 1], ['b', disc(8.4, 33, 44), 1], ['k', disc(3.8, 34, 44), 1], ['b', 'M50 50L43 56L50 74Z', -1], ['k', 'M12 26L46 40L50 34V28L34 20Z', 1], ['A', 'M34 70L40 76L34 82L28 76ZM46 78L50 82L50 90L42 84Z', 1],
  ] },
  shark: { name: 'Deep End', colours: ['#1fb7d9', '#ffffff', '#05202b', '#ffffff'], layers: [
    ['a', ring(43, 49)], ['k', disc(43)], ['a', 'M27 58C31 36 47 18 77 13C66 29 66 45 73 58Z'], ['A', 'M77 13C66 29 66 45 73 58H60C58 42 62 26 77 13Z'], ['b', 'M10 62C18 55 24 55 32 62S46 69 54 62S68 55 76 62S86 67 90 62V70C84 75 80 74 74 70S62 63 54 70S40 77 32 70S18 63 10 70Z'], ['a', 'M17 77C24 71 28 72 34 77S47 83 54 77S66 71 73 77L82 78L74 86L54 85L34 85L24 84Z'],
  ] },
  widow: { name: 'Widow', colours: ['#16161c', '#ff2f3f', '#f3eee4', '#ff2f3f'], layers: [
    ['a', 'M50 40C36 42 30 54 32 70C34 84 42 92 50 95ZM50 20C41 20 38 28 40 36L50 42Z', 1], ['a', 'M41 34L26 26L22 6L18 8L20 30L39 42ZM39 38L16 40L4 24L1 27L14 47L39 45ZM37 47L18 56L6 78L10 80L22 61L36 53ZM35 58L24 70L24 92L28 93L29 72L35 66Z', 1], ['b', 'M50 58L41 52L45 66L41 80L50 74Z', -1], ['b', 'M45 26L48 28L46 31Z', 1],
  ] },
  moth: { name: 'Night Moth', colours: ['#e9b872', '#7a3b1d', '#1c0d07', '#fff1cf'], layers: [
    ['a', 'M47 30L28 12L4 10L8 36L22 52L46 54Z', -1], ['A', 'M46 54L24 54L20 72L30 92L40 80L48 66Z', 1], ['b', 'M12 16L26 18L38 32L20 30ZM28 60L40 60L34 78L28 72Z', 1], ['k', disc(6, 25, 38), 1], ['w', disc(3.4, 25, 38), 1], ['b', 'M50 24L45 30L45 62L50 88Z', -1], ['b', 'M48 26L40 8L34 4L37 12L46 28Z', 1],
  ] },
  oni: { name: 'Oni', colours: ['#e0202a', '#ffc33a', '#180507', '#fff4e0'], layers: [
    ['b', 'M32 24C22 22 16 14 17 1C24 10 32 12 40 18Z', -1], ['a', 'M50 16L34 18L18 30L12 52L18 74L32 90L50 97Z', -1], ['k', 'M18 38L45 50L44 56L32 58L20 48Z', 1], ['b', 'M27 45.6L41 51.6L39 54.6L31 53.4Z', 1], ['A', 'M50 24L46 26L48 44L50 46ZM36 25L42 40L30 32Z', 1], ['k', 'M50 58L42 62L46 66L50 65Z', 1], ['k', 'M50 70L26 68L30 84L42 90L50 91Z', 1], ['w', 'M27.6 69L35 69.6L31 58ZM39 70L46 70.4L43 78ZM31 84L38 88L37 77Z', 1],
  ] },
  phalanx: { name: 'Phalanx', colours: ['#d9a23c', '#c8202c', '#150e06', '#ffe9b0'], layers: [
    ['b', 'M50 2C38 2 30 8 28 18L50 14Z', -1], ['b', 'M50 2L45 3V20H50Z', 1], ['a', 'M50 13C28 13 16 28 16 50L18 86L34 97L40 74L38 60L50 62Z', -1], ['w', 'M50 13C47 13 45 13.4 44.4 14L46 62L50 63Z', -1], ['k', 'M19 45L44 50L46 62L38 60L41 76L35 95L38 97L50 80V66L46 62L43 55L28 58Z', 1], ['k', 'M50 63H45L43 96H50Z', 1],
  ] },
  gasmask: { name: 'Clean Air', colours: ['#6c7a52', '#ffb31f', '#0f120b', '#d7e2b8'], layers: [
    ['a', 'M50 5C30 5 15 17 14 38L16 62L28 80L50 86Z', -1], ['k', 'M19 36C24 28 40 30 45 38L42 55L28 58L20 50Z', 1], ['b', 'M23.6 38C28 32.6 37 34 41 39.6L39 51.6L29 54L24 48Z', 1], ['w', 'M27 39L33 37L28 48L25.6 46Z', 1], ['k', disc(17, 50, 76)], ['W', disc(14, 50, 76)], ['k', bars([[40, 69.4, 20, 3], [38, 74.6, 24, 3], [40, 79.8, 20, 3]])], ['A', 'M14 62L3 66L6 84L20 86L26 76Z', -1],
  ] },

  ace: { name: 'Ace', colours: ['#f3eee4', '#ff3b2f', '#121317', '#ffffff'], layers: [
    ['a', 'M50 3C46 14 10 34 10 58C10 76 30 82 44 70C43 82 40 90 34 97H50Z', -1], ['b', star(5, 7.4, 19, 50, 50)],
  ] },
  star: { name: 'Lodestar', colours: ['#ffcf33', '#ffffff', '#171005', '#ffffff'], layers: [['a', rays(5, 19, 48, 0)], ['A', rays(5, 19, 48, 1)]] },
  compass: { name: 'True North', colours: ['#f3eee4', '#ff5a2f', '#0e1a24', '#5ca7d6'], layers: [
    ['w', ring(35, 41)], ['w', rays(4, 9, 32, 0, 45)], ['W', rays(4, 9, 32, 1, 45)], ['a', rays(4, 9, 48, 0)], ['A', rays(4, 9, 48, 1)], ['b', 'M50 2L43.6 43.6L50 50Z'], ['B', 'M50 2L56.4 43.6L50 50Z'],
  ] },
  bolt: { name: 'Voltage', colours: ['#ffe11f', '#5a2bff', '#0d0720', '#ffffff'], layers: [['b', disc(46)], ['k', disc(39)], ['a', 'M60 1L20 55H44L36 99L82 39H56Z'], ['A', 'M36 99L82 39H70L46 74L52 52H44Z']] },
  flame: { name: 'Burner', colours: ['#ff5a1f', '#ffc21f', '#1c0703', '#fff3c4'], layers: [
    ['a', 'M54 2C58 20 82 32 84 60C85 82 70 97 50 97C30 97 15 83 16 62C17 48 26 42 28 28C36 34 38 40 38 46C46 36 54 22 54 2Z'], ['A', 'M54 2C58 20 82 32 84 60C85 82 70 97 50 97C66 88 72 74 66 58C62 46 52 34 54 2Z'], ['b', 'M52 40C54 52 68 58 68 74C68 87 60 94 50 94C39 94 32 86 32 76C32 68 37 64 38 58C42 62 44 64 45 66C50 60 53 50 52 40Z'], ['w', 'M50 68C52 75 58 78 58 84C58 90 55 93 50 93C45 93 42 90 42 85C42 79 49 76 50 68Z'],
  ] },
  crown: { name: 'Kingmaker', colours: ['#ffc52e', '#e0202a', '#1a1004', '#fff0b8'], layers: [
    ['a', 'M50 12L36 48L20 26L4 34L16 78H50Z', -1], ['a', disc(6, 50, 12)], ['a', disc(5.4, 5, 32), 1], ['A', 'M16 78L18 86H50V74H15Z', 1], ['b', 'M50 52L43 62L50 72Z', -1], ['b', 'M28 58L23 65L28 72L33 65Z', 1], ['w', bars([[16, 88, 68, 6]])],
  ] },
  anchor: { name: 'Dry Dock', colours: ['#f3eee4', '#ffb01f', '#0b1f33', '#ffffff'], layers: [
    ['a', ring(6.6, 13, 0, 360, 50, 16)], ['a', 'M46 28H50V96L42 90L20 78L12 62L6 66L8 46L26 56L20 60C24 70 34 80 45 82Z', -1], ['b', 'M26 36H50V44H26Z', -1],
  ] },
  trident: { name: 'Tidebreaker', colours: ['#35e0c4', '#ffd45c', '#052521', '#e9fffa'], layers: [
    ['a', 'M50 1L42 18L46 22V54H50Z', -1], ['a', 'M20 8L12 26L16 28C14 46 26 60 46 60L50 62V52H46C32 50 24 42 25 28L30 26Z', -1], ['b', 'M40 60H50V67H40Z', -1], ['a', 'M46 67H50V98L46 92Z', -1],
  ] },
  knives: { name: 'Cross Blades', colours: ['#e3e9ef', '#ff5a1f', '#11151a', '#ffffff'], layers: [
    ['a', BLADE, { r: 42 }], ['A', EDGE, { r: 42 }], ['b', GRIP, { r: 42, m: -1 }], ['a', BLADE, { r: -42 }], ['A', EDGE, { r: -42 }], ['b', GRIP, { r: -42, m: -1 }],
  ] },
  axes: { name: 'Breach', colours: ['#d2d8de', '#e0202a', '#14161a', '#ffffff'], layers: [
    ['b', 'M46 4H54V98H46Z', { r: 40 }], ['a', 'M54 8L66 4C78 12 80 34 68 44L54 36Z', { r: 40 }], ['A', 'M66 4C78 12 80 34 68 44L64 40C70 30 70 18 63 6Z', { r: 40 }], ['b', 'M46 4H54V98H46Z', { r: -40 }], ['a', 'M46 8L34 4C22 12 20 34 32 44L46 36Z', { r: -40 }], ['A', 'M34 4C22 12 20 34 32 44L36 40C30 30 30 18 37 6Z', { r: -40 }],
  ] },
  hammer: { name: 'Slammer', colours: ['#ff5a1f', '#f3eee4', '#170a05', '#ffd21f'], layers: [
    ['b', 'M45 36H55V92L50 98L45 92Z', { r: 24 }], ['a', 'M18 12L24 6H76L82 12V38L76 44H24L18 38Z', { r: 24 }], ['A', 'M18 26H82V38L76 44H24L18 38Z', { r: 24 }], ['k', bars([[30, 6, 3.4, 38], [66.6, 6, 3.4, 38]]), { r: 24 }], ['w', 'M4 40L18 46L16 50ZM0 58L16 57L16 61ZM8 78L19 68L22 71Z'],
  ] },
  grenade: { name: 'Pin Puller', colours: ['#7c9a3f', '#ffc21f', '#10140a', '#e7efd0'], layers: [
    ['w', 'M40 6H66L84 38L80 62L74 60L77 40L62 18H40Z'], ['W', 'M36 14H60V28H36Z'], ['a', 'M48 28C28 28 16 42 16 62C16 82 30 97 48 97Z'], ['A', 'M48 28C68 28 80 42 80 62C80 82 66 97 48 97Z'], ['k', bars([[17, 46, 62, 3.4], [15, 62, 66, 3.4], [18, 78, 60, 3.4], [33, 29, 3.4, 66], [60, 29, 3.4, 66]])], ['b', ring(8, 13, 0, 360, 19, 19)], ['b', bars([[29, 18, 10, 4]])],
  ] },
  bomb: { name: 'Short Fuse', colours: ['#2b2f38', '#ffb01f', '#f3eee4', '#ff5a1f'], layers: [
    ['a', disc(34, 44, 62)], ['A', 'M44 96A34 34 0 0 0 68 38C74 66 62 84 44 96Z'], ['a', 'M56 22L74 34L66 46L48 34Z'], ['b', 'M66 25C70 14 78 10 86 14L83 20C78 18 75 20 72 28Z'], ['w', star(8, 6, 15, 86, 15)], ['b', star(8, 3, 8, 86, 15)], ['k', 'M22 54C25 46 30 42 36 40L37 45C32 47 29 51 27 56Z'],
  ] },
  rounds: { name: 'Three Round', colours: ['#e6a83a', '#c65a2c', '#160e06', '#ffe2a0'], layers: [
    ['b', 'M20 6C12 18 9 28 9 38H20ZM50 2C42 14 39 24 39 34H50ZM80 6C72 18 69 28 69 38H80Z'], ['B', 'M20 6C28 18 31 28 31 38H20ZM50 2C58 14 61 24 61 34H50ZM80 6C88 18 91 28 91 38H80Z'], ['a', bars([[8, 41, 12, 46], [38, 37, 12, 50], [68, 41, 12, 46]])], ['A', bars([[20, 41, 12, 46], [50, 37, 12, 50], [80, 41, 12, 46]])], ['w', bars([[6, 90, 28, 6], [36, 90, 28, 6], [66, 90, 28, 6]])],
  ] },
  reticle: { name: 'Dead Center', colours: ['#ff2f3f', '#ffffff', '#120507', '#ffffff'], layers: [['a', ring(31, 38, 8, 82)], ['a', ring(31, 38, 98, 172)], ['a', ring(31, 38, 188, 262)], ['a', ring(31, 38, 278, 352)], ['b', 'M47 2H53L51.6 34H48.4ZM47 98H53L51.6 66H48.4ZM2 47V53L34 51.6V48.4ZM98 47V53L66 51.6V48.4Z'], ['a', 'M50 40L60 50L50 60L40 50Z']] },
  eye: { name: 'Lookout', colours: ['#f3eee4', '#19b5a5', '#0a1f1d', '#ffcf33'], layers: [
    ['w', rays(12, 27, 48, 0)], ['W', rays(12, 27, 48, 1)], ['k', disc(33)], ['a', 'M12 50C24 30 38 24 50 24C62 24 76 30 88 50C76 70 62 76 50 76C38 76 24 70 12 50Z'], ['b', disc(20)], ['B', 'M50 30A20 20 0 0 1 50 70Z'], ['k', disc(10)], ['a', disc(4.4, 44, 43)],
  ] },
  tilt: { name: 'Full Tilt', colours: ['#dfe5ea', '#ff5a1f', '#12161b', '#ffd21f'], layers: [
    ['a', 'M40 8H60L94 50H74Z'], ['A', 'M74 50H94L60 92H40Z'], ['b', 'M20 22H36L58 50H42Z'], ['B', 'M42 50H58L36 78H20Z'], ['w', 'M4 34H13L25 50H16Z'], ['W', 'M16 50H25L13 66H4Z'],
  ] },
  wings: { name: 'Airborne', colours: ['#f3eee4', '#ffb01f', '#0d1a2b', '#ffffff'], layers: [
    ['a', 'M44 40L4 18L10 36L18 38L16 47L25 48L24 57L33 57L34 66L46 64Z', -1], ['k', 'M12 30L40 46L40 49L16 38ZM22 42L42 54L42 57L24 49Z', 1], ['b', 'M50 14L36 20V46C36 60 42 70 50 78Z', -1], ['k', star(5, 4.4, 11, 50, 40)],
  ] },
  guard: { name: 'Old Guard', colours: ['#28446b', '#ffc52e', '#060d18', '#f3eee4'], layers: [['b', SHIELD, -1], ['a', 'M50 12L15 21V48C15 67 30 80 50 88Z', -1], ['w', 'M50 28L24 42V52L50 38Z', -1], ['w', 'M50 44L24 58V68L50 54Z', -1], ['b', 'M50 60L30 71L36 77L50 70Z', -1]] },
  helm: { name: 'Helmsman', colours: ['#c98a45', '#ffcf6b', '#1a0f07', '#fff0cc'], layers: [
    ...[0, 45, 90, 135, 180, 225, 270, 315].map((r): Layer => ['b', 'M47.4 40H52.6V12L54.4 10L53 1H47L45.6 10L47.4 12Z', { r }]), ['a', ring(25, 36)], ['A', ring(28.6, 32.4)], ['a', disc(11)], ['w', disc(4.6)],
  ] },
  peak: { name: 'High Ground', colours: ['#dfe9f2', '#ff6a3a', '#101b2a', '#ffb98a'], layers: [
    ['b', disc(30, 50, 36)], ['w', bars([[14, 44, 72, 2.6]])], ['a', 'M50 18L22 64L50 70Z'], ['A', 'M50 18L78 64L50 70Z'], ['k', 'M4 92L30 49.6L34 62L42 52L44 70L50 60V92Z'], ['k', 'M96 92L69 48.4L64 60L56 50L55 66L50 60V92Z'],
  ] },
  core: { name: 'Core Runner', colours: ['#ff7a1f', '#ffe08a', '#1b0c03', '#ffffff'], layers: [
    ['A', 'M50 60C24 60 4 67 4 77S24 96 50 96S96 87 96 77S76 60 50 60ZM50 69C67 69 82 72.6 82 77S67 85 50 85S18 81.4 18 77S33 69 50 69Z'], ['b', 'M50 10L76 25V55L50 70L24 55V25Z'], ['w', 'M50 10L76 25L50 40L24 25Z'], ['B', 'M76 25V55L50 70V40Z'], ['k', 'M50 24L62 31V49L50 56L38 49V31Z'], ['a', 'M50 30L56.6 34V46L50 50L43.4 46V34Z'],
    ['a', 'M4 77C4 87 24 96 50 96S96 87 96 77C94 83 75 87 50 87S6 83 4 77Z'],
  ] },
  fist: { name: 'Knuckle Up', colours: ['#f0a765', '#1f2530', '#160d08', '#ff3b2f'], layers: [
    ['a', 'M16 30L20 18H33V48H16Z'], ['a', 'M35 14H50V48H35Z'], ['A', 'M52 14H66V48H52Z'], ['A', 'M68 20H80L85 32V48H68Z'], ['a', 'M10 42L20 50H60V64H42L22 74L10 62Z'], ['A', 'M62 50H85V66L76 78H26L42 66H62Z'], ['b', 'M26 80H77V97H26Z'], ['w', bars([[26, 85, 51, 5]])],
  ] },
  dice: { name: 'Snake Eyes', colours: ['#f3eee4', '#e0202a', '#141519', '#ffffff'], layers: [
    ['a', 'M50 3L91 26L50 49L9 26Z'], ['A', 'M9 26L50 49V97L9 74Z'], ['W', 'M91 26L50 49V97L91 74Z'], ['b', 'M50 18C58 18 64 21.6 64 26S58 34 50 34S36 30.4 36 26S42 18 50 18Z'], ['k', 'M20 48C24 49 26 54 25 58S20 63 17 61S13 54 14 51S17 47 20 48ZM40 72C44 73 46 78 45 82S40 87 37 85S33 78 34 75S37 71 40 72Z'], ['k', 'M72 56C76 54 80 57 80 62S76 73 72 74S64 73 64 67S68 58 72 56Z'],
  ] },
  seven: { name: 'Lucky Seven', colours: ['#ff2f55', '#ffe11f', '#17060c', '#ffffff'], layers: [['b', star(16, 40, 49)], ['k', disc(37)], ['a', 'M27 22H75V36L55 80H37L55 40H42L38 47H27Z'], ['A', 'M75 36L55 80H46L68 34V22H75Z']] },
  hourglass: { name: 'Last Minute', colours: ['#f3eee4', '#ff8a1f', '#17120c', '#9fd3e6'], layers: [
    ['a', bars([[16, 4, 68, 10], [16, 86, 68, 10]])], ['w', 'M24 16H50V84H24C24 66 34 58 44 50C34 42 24 34 24 16Z', -1], ['b', 'M32 28H68C66 36 60 42 50 48C40 42 34 36 32 28ZM50 56L52 64C62 68 68 74 70 82H30C32 74 38 68 48 64Z'], ['A', bars([[16, 10, 68, 4], [16, 92, 68, 4]])],
  ] },
  gem: { name: 'Hard Cut', colours: ['#4fe3ff', '#b7f6ff', '#04232e', '#ffffff'], layers: [
    ['a', 'M22 12L4 36L50 94L30 36Z'], ['b', 'M22 12L30 36H50V12Z'], ['w', 'M22 12L4 36H30Z'], ['b', 'M30 36L50 94V36Z'], ['a', 'M50 12V36H70L78 12Z'], ['A', 'M50 36V94L70 36Z'], ['a', 'M78 12L96 36H70Z'], ['A', 'M96 36L50 94L70 36Z'],
  ] },
  wheel: { name: 'Rotation', colours: ['#aeb9c4', '#ff5a1f', '#0f1317', '#ffffff'], layers: [
    ['b', ring(42, 48)], ['k', disc(42)], ...[0, 45, 90, 135, 180, 225, 270, 315].flatMap((r): Layer[] => [['a', 'M50 50L47 12C58 9 66 12 70 18Z', { r }], ['A', 'M50 50L60 12.6C64 14 68 15 70 18Z', { r }]]), ['k', disc(12)], ['b', disc(8)],
  ] },
} satisfies Record<string, Emblem>
export type EmblemId = keyof typeof EMBLEMS
/** What a player can wear, in the order of the menu. `look.patch` counts along this list, `PATCHES` in shared/look.ts has the names. */
export const PATCH_IDS = Object.keys(EMBLEMS) as EmblemId[]
export const patchId = (i: number): EmblemId => PATCH_IDS[i] ?? PATCH_IDS[0]

const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const mix = (c: string, to: number, k: number) => '#' + hex(c).map(v => Math.round(v + (to - v) * k).toString(16).padStart(2, '0')).join('')
const shades = ([a, b, k, w]: readonly string[]): Record<Shade, string> => ({ a, A: mix(a, 0, 0.28), b, B: mix(b, 0, 0.28), k, w, W: mix(w, 0, 0.2) })
const dark: Partial<Record<Shade, Shade>> = { a: 'A', b: 'B', w: 'W' }

/** The shapes as they are to be filled, back to front. Everything that draws an emblem goes through here. */
export function shapes(id: EmblemId | Emblem, colours?: readonly string[]) {
  const e: Emblem = typeof id === 'object' ? id : EMBLEMS[id] ?? EMBLEMS[PATCH_IDS[0]], s = shades([0, 1, 2, 3].map(i => colours?.[i] ?? e.colours[i])), out: { fill: string; path: string; turn: number; flip: boolean }[] = []
  for (const [shade, path, more] of e.layers) {
    const turn = typeof more === 'object' ? more.r : 0, twin = typeof more === 'object' ? more.m : more
    out.push({ fill: s[shade], path, turn, flip: false })
    if (twin) out.push({ fill: s[twin < 0 ? dark[shade] ?? shade : shade], path, turn, flip: true })
  }
  return { list: out, line: s.k }
}
/** Draws an emblem into a square of a canvas. It gets a line of its darkest colour around it, so it holds on any ground. */
export function paint(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, id: EmblemId | Emblem, x: number, y: number, size: number, colours?: readonly string[], line = 5) {
  const { list, line: edge } = shapes(id, colours), k = size / (100 + line * 2)
  const each = (f: (p: Path2D, fill: string) => void) => { for (const s of list) { g.save(); g.translate(x + size / 2, y + size / 2); g.scale(k, k); g.rotate((s.turn * Math.PI) / 180); if (s.flip) g.scale(-1, 1); g.translate(-50, -50); f(new Path2D(s.path), s.fill); g.restore() } }
  g.lineJoin = 'round'
  if (line) { g.strokeStyle = edge; g.lineWidth = line * 2; each(p => g.stroke(p)); g.fillStyle = edge; each(p => g.fill(p, 'evenodd')) }
  // A hair of its own colour around each shape closes the seams between neighbours.
  g.lineWidth = 0.5
  each((p, fill) => { g.fillStyle = g.strokeStyle = fill; g.fill(p, 'evenodd'); g.stroke(p) })
}
/** An emblem on a canvas of its own: put it in the page, or make a texture of it. */
export function emblem(id: EmblemId | Emblem, size: number, colours?: readonly string[], line = 5): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = size
  paint(c.getContext('2d')!, id, 0, 0, size, colours, line)
  return c
}
/** A faction as it stands in a match: white like its name, with only a stroke of the colour its side has for the reader. Whoever plays for Redline is blue, and a blue "Redline" reads like a mistake. */
export const crest = (team: number, size: number, side: string) => emblem(team ? 'redline' : 'vanguard', size, ['#f4f1ea', side, '#0b0c0f', '#ffffff'])
