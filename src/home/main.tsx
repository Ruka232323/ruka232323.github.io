import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/base.css'
import './inicio.css'
import { ProvedorIdioma } from '../lib/i18n'
import { Inicio } from './Inicio'

createRoot(document.getElementById('raiz')!).render(<StrictMode><ProvedorIdioma><Inicio /></ProvedorIdioma></StrictMode>)
