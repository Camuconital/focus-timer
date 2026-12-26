import { createRoot } from 'react-dom/client'
import { bridge } from './platform.ts'
import App from './App.tsx'
import './style.css'

if (bridge) document.body.classList.add('hosted')
createRoot(document.getElementById('root')!).render(<App/>)
