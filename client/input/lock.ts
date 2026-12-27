/** Taking the mouse into the picture and letting go of it, in every browser. */
import { settings } from '../settings.ts'

/** Whether this browser gives the mouse as it is, without what the system adds. */
let bare = true
export const rawOn = () => bare && settings.raw
/** Currently locked pointer element across standard and prefixed Safari implementations. */
export function lockedElement(): Element | null {
  const d = document as Document & { webkitPointerLockElement?: Element | null }
  return d.pointerLockElement ?? d.webkitPointerLockElement ?? null
}
/** Releases pointer lock and any held keyboard lock safely. */
export function dropLock() {
  const d = document as Document & { webkitExitPointerLock?(): void }
  try { if (lockedElement()) (d.exitPointerLock ?? d.webkitExitPointerLock)?.call(d) } catch {}
  try { (navigator as { keyboard?: { unlock?(): void } }).keyboard?.unlock?.() } catch {}
}
/** Takes the pointer. Without desktop acceleration where supported, falling back cleanly on Safari/Firefox when unadjustedMovement is rejected. */
export function grab(el: HTMLElement) {
  const t = el as HTMLElement & { requestPointerLock?(o?: object): Promise<void> | void; webkitRequestPointerLock?(): void }
  const plain = () => {
    try {
      const r = t.requestPointerLock ? t.requestPointerLock() : t.webkitRequestPointerLock?.()
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {})
    } catch {}
  }
  if (!rawOn() || !t.requestPointerLock) { plain(); return }
  let retried = false
  const retry = () => { if (retried) return; retried = true; bare = false; plain() }
  const onErr = () => { cleanup(); if (lockedElement() !== el) retry() }
  const onOk = () => cleanup()
  const cleanup = () => { document.removeEventListener('pointerlockerror', onErr); document.removeEventListener('pointerlockchange', onOk) }
  document.addEventListener('pointerlockerror', onErr, { once: true })
  document.addEventListener('pointerlockchange', onOk, { once: true })
  setTimeout(cleanup, 500)
  try {
    const r = t.requestPointerLock({ unadjustedMovement: true })
    if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => { cleanup(); retry() })
  } catch { cleanup(); retry() }
}
