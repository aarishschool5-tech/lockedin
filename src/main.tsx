import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Root from './screens/Auth'
import { watchForUpdates } from './lib/updates'

// tidy the address after an update reload
if (new URL(location.href).searchParams.has('v')) history.replaceState(null, '', location.pathname + location.hash)
watchForUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
