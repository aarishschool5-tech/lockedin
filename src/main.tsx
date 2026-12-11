import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { keepUpright } from './lib/upright'
import Root from './screens/Auth'
import { watchForUpdates } from './lib/updates'

// tidy the address after an update reload
if (new URL(location.href).searchParams.has('v')) history.replaceState(null, '', location.pathname + location.hash)
watchForUpdates()

// iOS Safari ignores user-scalable=no for pinches; block its gesture events instead
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false })

keepUpright()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
