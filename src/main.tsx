import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(<App />)

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !(window as any).Capacitor) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
