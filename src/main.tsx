import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces/index.css'
import '@fontsource-variable/manrope/index.css'
import './styles/index.css'
import { audioEngine } from './audio/engine'
import App from './App'

// 首次用户手势就创建并解锁 AudioContext，避免第一次按下琴键时才初始化带来的延迟
if (typeof window !== 'undefined') {
  const unlock = () => {
    audioEngine.resume()
    window.removeEventListener('pointerdown', unlock, true)
    window.removeEventListener('keydown', unlock, true)
  }
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true })
  window.addEventListener('keydown', unlock, { capture: true })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
