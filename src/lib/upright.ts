// Keeps the app exactly as it looks in portrait when a phone is turned sideways.
// iPhone can't lock a web app's rotation, so when the screen turns we turn the app
// back the other way by the same angle: to the person holding the phone, nothing moves.
// (Android also gets "orientation": "portrait" from the manifest when installed.)

function angle(): number {
  const a = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0
  return ((a % 360) + 360) % 360
}

function apply() {
  const html = document.documentElement
  const w = window.innerWidth
  const h = window.innerHeight
  const a = angle()
  const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(w, h) <= 500
  const sideways = phone && w > h && (a === 90 || a === 270)
  html.classList.toggle('upright', sideways)
  if (!sideways) return
  // screen turned +90 (counter-clockwise) → turn the app −90, and the other way round
  html.style.setProperty('--upright-rot', a === 90 ? '-90deg' : '90deg')
  html.style.setProperty('--upright-w', `${h}px`)
  html.style.setProperty('--upright-h', `${w}px`)
}

export function keepUpright() {
  apply()
  window.addEventListener('resize', apply)
  window.addEventListener('orientationchange', () => setTimeout(apply, 50))
  screen.orientation?.addEventListener?.('change', apply)
}
