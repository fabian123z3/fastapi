import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
// import App from './App.tsx'
import Enrolamiento from './enrolamiento.tsx'
import Marcaje from './Marcaje.tsx'
import { AppProvider } from './context/AppContext';


createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <AppProvider>
            <BrowserRouter>
                <Routes>
                    {/* Página principal */}
                    <Route path="/" element={<Marcaje />} />

                    {/* Nueva ruta de enrolamiento */}
                    <Route path="/enrolamiento" element={<Enrolamiento />} />
                    {/* <Route path="/marcaje" element={<Marcaje />} /> */}
                </Routes>
            </BrowserRouter>
        </AppProvider>
    </StrictMode>,
)
