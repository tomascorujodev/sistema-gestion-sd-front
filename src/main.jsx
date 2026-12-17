import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { activarArrastreDeTablas } from './dragScroll'
import { prepararInstalacion } from './instalacion'

activarArrastreDeTablas()
prepararInstalacion()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
