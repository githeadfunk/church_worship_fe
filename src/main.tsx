import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { Auth0ProviderWithNavigate } from './auth/Auth0ProviderWithNavigate'
import './styles/index.css'

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
      <Auth0ProviderWithNavigate>
        <App />
      </Auth0ProviderWithNavigate>
    </BrowserRouter>,
)
