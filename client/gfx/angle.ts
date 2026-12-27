/** Angles of view. Settings and films count them across the picture, three.js from bottom to top. Whoever takes one for the other gets a telescope. */
const HALF = Math.PI / 360, WIDE = 16 / 9
/** From bottom to top, for so many degrees across. */
export const upright = (across: number, zoom = 1) => Math.atan(Math.tan(across * HALF) / WIDE / zoom) / HALF
/** Across, for so many degrees from bottom to top. */
export const across = (up: number) => Math.atan(Math.tan(up * HALF) * WIDE) / HALF
/** How much nearer things look than to the naked eye, 1 or more: for whatever is drawn rougher from afar. */
export const sight = { zoom: 1 }
const NAKED = Math.tan(upright(100) * HALF)
/** Told by the view whenever the camera opens or narrows: `up` is its angle from bottom to top. */
export const sighted = (up: number) => { sight.zoom = Math.max(1, NAKED / Math.tan(up * HALF)) }
