import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Idioma = 'pt' | 'en'
/** Texto nos dois idiomas do site. */
export type Txt = Record<Idioma, string>

const CHAVE = 'portfolio:idioma'
const Ctx = createContext<{ idioma: Idioma; mudar: (i: Idioma) => void }>({ idioma: 'pt', mudar: () => {} })

function inicial(): Idioma {
  try {
    const salvo = localStorage.getItem(CHAVE)
    if (salvo === 'pt' || salvo === 'en') return salvo
  } catch { /* armazenamento bloqueado: segue com o idioma do navegador */ }
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

export function ProvedorIdioma({ children }: { children: ReactNode }) {
  const [idioma, setIdioma] = useState<Idioma>(inicial)
  useEffect(() => { document.documentElement.lang = idioma === 'pt' ? 'pt-BR' : 'en' }, [idioma])
  const mudar = (i: Idioma) => {
    setIdioma(i)
    try { localStorage.setItem(CHAVE, i) } catch { /* idem */ }
  }
  return <Ctx value={{ idioma, mudar }}>{children}</Ctx>
}

/** `const { t, idioma } = useIdioma(); t({ pt: 'Salvar', en: 'Save' })` */
export function useIdioma() {
  const { idioma, mudar } = useContext(Ctx)
  return { idioma, mudar, t: (x: Txt) => x[idioma], local: idioma === 'pt' ? 'pt-BR' : 'en-US' }
}

export function SeletorIdioma() {
  const { idioma, mudar } = useIdioma()
  return (
    <div className="idioma" role="group" aria-label={idioma === 'pt' ? 'Idioma' : 'Language'}>
      <button type="button" lang="pt-BR" aria-label="PT, Português" aria-pressed={idioma === 'pt'} onClick={() => mudar('pt')}>PT</button>
      <button type="button" lang="en" aria-label="EN, English" aria-pressed={idioma === 'en'} onClick={() => mudar('en')}>EN</button>
    </div>
  )
}
