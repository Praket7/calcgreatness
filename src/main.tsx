import { createRoot } from 'react-dom/client'
import App from './App'
import { ButtonTooltips } from './components/ButtonTooltips'
import 'mathlive/fonts.css'
import './styles.css'
import './studio.css'
createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <ButtonTooltips />
  </>,
)
