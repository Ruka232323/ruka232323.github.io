import { StrictMode, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/base.css'
import { ProvedorIdioma, SeletorIdioma, useIdioma } from './i18n'
import { projeto, projetos, type Slug } from '../data/projetos'
import { perfil } from '../data/perfil'

function Casca({ slug, children }: { slug: Slug; children: ReactNode }) {
  const { t } = useIdioma()
  const p = projeto(slug)
  const proximo = projetos[(projetos.indexOf(p) + 1) % projetos.length]!
  const titulo = `${t(p.nome)} | ${perfil.nome}`
  useEffect(() => { document.title = titulo }, [titulo])
  return (
    <>
      <header className="casca-topo">
        <a href="/">{t({ pt: 'Voltar ao portfólio', en: 'Back to portfolio' })}</a>
        <SeletorIdioma />
      </header>
      <main className="casca">
        <div className="casca-cab">
          <h1>{t(p.nome)}</h1>
          <p>{t(p.resumo)}</p>
        </div>
        {children}
        <section className="casca-notas" aria-labelledby="notas">
          <h2 id="notas">{t({ pt: 'Como foi feito', en: 'How it was made' })}</h2>
          <div style={{ display: 'grid', gap: '1.25rem' }}>
            <p>{t(p.desafio)}</p>
            <div><h3>{t({ pt: 'Limites', en: 'Limits' })}</h3><p>{t(p.limite)}</p></div>
            <p className="tecs">{p.tecs.join(', ')}</p>
            <p>
              <a href={`${perfil.repositorio}/tree/main/${slug === 'api' ? 'server' : `src/projects/${slug}`}`}>{t({ pt: 'Ver o código', en: 'View the code' })}</a>
              {' '}{t({ pt: 'ou abrir o próximo projeto:', en: 'or open the next project:' })}{' '}
              <a href={`/projetos/${proximo.slug}/`}>{t(proximo.nome)}</a>
            </p>
          </div>
        </section>
      </main>
    </>
  )
}

/** Monta uma página de projeto. Uso em src/projects/<slug>/main.tsx: `montar('relevo', <Relevo />)` */
export function montar(slug: Slug, demo: ReactNode) {
  createRoot(document.getElementById('raiz')!).render(
    <StrictMode><ProvedorIdioma><Casca slug={slug}>{demo}</Casca></ProvedorIdioma></StrictMode>,
  )
}
