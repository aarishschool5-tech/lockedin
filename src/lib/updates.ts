// Keeps the home-screen app up to date: when it's opened (or brought back), check whether
// a newer version has been published and reload into it. Your data is saved first, so nothing is lost.
const currentScript = () => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? ''

export async function newVersionAvailable(): Promise<boolean> {
  if (import.meta.env.DEV) return false
  try {
    const res = await fetch(`./index.html?check=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return false
    const html = await res.text()
    const m = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)
    return !!m && !!currentScript() && m[1] !== currentScript()
  } catch {
    return false // offline: keep using this version
  }
}

export function reloadApp() {
  const u = new URL(window.location.href)
  u.searchParams.set('v', String(Date.now()))
  window.location.replace(u.toString())
}

let lastCheck = 0
export function watchForUpdates() {
  const check = async () => {
    if (Date.now() - lastCheck < 60_000) return
    lastCheck = Date.now()
    if (await newVersionAvailable()) {
      // give pending saves a moment to finish
      setTimeout(reloadApp, 1500)
    }
  }
  void check()
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void check())
}
