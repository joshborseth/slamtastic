/* Scales the 1920 by 1080 mockup to the window, centred, the way the game fills any screen. */
function fit() {
  const s = document.querySelector('.stage'), k = Math.min(innerWidth / 1920, innerHeight / 1080)
  s.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px, ${(innerHeight - 1080 * k) / 2}px) scale(${k})`
}
addEventListener('resize', fit)
addEventListener('DOMContentLoaded', () => {
  /* Black Ice is the look. ?skin=blackout, bone, field or ice shows an earlier trial, ?skin=kit the yellow one. */
  document.body.dataset.skin = new URLSearchParams(location.search).get('skin') ?? 'blackice'
  if (document.body.dataset.skin === 'kit') delete document.body.dataset.skin
  fit()
  for (const e of document.querySelectorAll('[data-icon]')) e.innerHTML = window.ICON[e.dataset.icon]
  for (const e of document.querySelectorAll('[data-wordmark]')) e.innerHTML = window.WORDMARK
})
