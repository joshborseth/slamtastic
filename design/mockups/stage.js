/* Scales the 1920 by 1080 mockup to the window, centred, the way the game fills any screen. */
function fit() {
  const s = document.querySelector('.stage'), k = Math.min(innerWidth / 1920, innerHeight / 1080)
  s.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px, ${(innerHeight - 1080 * k) / 2}px) scale(${k})`
}
addEventListener('resize', fit)
addEventListener('DOMContentLoaded', () => {
  /* ?skin=blackout (or bone, field, ice) picks a look from skins.css. */
  const skin = new URLSearchParams(location.search).get('skin')
  if (skin) document.body.dataset.skin = skin
  fit()
  for (const e of document.querySelectorAll('[data-icon]')) e.innerHTML = window.ICON[e.dataset.icon]
  for (const e of document.querySelectorAll('[data-wordmark]')) e.innerHTML = window.WORDMARK
})
