import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { KodiProvider } from './context/KodiContext.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <KodiProvider>
      <App />
    </KodiProvider>
  </StrictMode>,
)
