import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { installRandomUUID } from './lib/uuid.js'
import './styles.css'
import 'leaflet/dist/leaflet.css'

installRandomUUID(globalThis.crypto) // over http på lokalnettet (mobiltest), se uuid.js

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
