import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// The scoreboard font is bundled with the app (no Google Fonts call): works offline, no third party.
import '@fontsource/bebas-neue/latin-400.css'
import './index.css'
import App from './App.tsx'
import { installTapToSkip } from './ui/fx'
import { startUpdates } from './swUpdate'

installTapToSkip()
startUpdates()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
