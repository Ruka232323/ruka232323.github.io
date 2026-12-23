import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '../estilo/base.css'
import '../estilo/ui.css'
import { perfil } from '../dados/perfil'
import { projeto, projetos, type Slug } from '../dados/projetos'

export interface Caso {
  /** A situação na empresa e o que custa hoje. Um ou dois parágrafos. */
  problema: string[]
  /** O que a ferramenta faz a partir daí. */
  solucao: string[]
  /** Três a cinco decisões técnicas, cada uma com o porquê. */
  decisoes: { titulo: string; texto: string }[]
  /** Limites reais e o que faltaria para uso em produção. */
  limites: string[]
  tecnologias: string[]
  /** De onde vêm os dados da demonstração. */
  dados: string
}

export function Topo({ inicio = false }: { inicio?: boolean }) {
  return (
    <header className="topo">
      <div className="largura">
        <a className="marca" href="/">{perfil.nome}</a>
        <nav aria-label="Principal">
          <a href={inicio ? '#projetos' : '/#projetos'}>Projetos</a>
          <a href={inicio ? '#percurso' : '/#percurso'}>Percurso</a>
          <a href={inicio ? '#contacto' : '/#contacto'}>Contacto</a>
        </nav>
      </div>
    </header>
  )
}
export function Rodape() {
  return <footer className="rodape"><div className="largura"><span>{perfil.nome}</span><a href={perfil.repositorio}>Código deste site</a></div></footer>
}

function PaginaProjeto({ slug, caso, children }: { slug: Slug; caso: Caso; children: ReactNode }) {
  const p = projeto(slug)
  const seguinte = projetos[(projetos.indexOf(p) + 1) % projetos.length]!
  return (
    <>
      <Topo />
      <main>
        <div className="largura caso-cab">
          <h1>{p.nome}</h1>
          <p>{p.resumo}</p>
        </div>
        <section className="caso-demo" aria-label="Demonstração">
          <div>
            {children}
            <p className="caso-ficticio">{caso.dados}</p>
          </div>
        </section>
        <div className="largura">
          <div className="caso-texto">
            <section><h2>O problema</h2>{caso.problema.map((t) => <p key={t}>{t}</p>)}</section>
            <section><h2>A solução</h2>{caso.solucao.map((t) => <p key={t}>{t}</p>)}</section>
            <section><h2>Decisões técnicas</h2><ul className="decisoes">{caso.decisoes.map((d) => <li key={d.titulo}><h3>{d.titulo}</h3><p>{d.texto}</p></li>)}</ul></section>
            <section><h2>Limites</h2>{caso.limites.map((t) => <p key={t}>{t}</p>)}</section>
            <section><h2>Tecnologias</h2><p>{caso.tecnologias.join(', ')}. <a href={`${perfil.repositorio}/tree/main/src/projetos/${slug}`}>Ver o código deste projeto</a></p></section>
          </div>
          <nav className="caso-seguinte" aria-label="Outros projetos"><a href="/#projetos">Todos os projetos</a><a href={`/projetos/${seguinte.slug}/`}>Projeto seguinte: {seguinte.nome}</a></nav>
        </div>
      </main>
      <Rodape />
    </>
  )
}

/** Uso em src/projetos/<slug>/main.tsx: `montar('crm', caso, <Crm />)` */
export function montar(slug: Slug, caso: Caso, demo: ReactNode) {
  createRoot(document.getElementById('raiz')!).render(<StrictMode><PaginaProjeto slug={slug} caso={caso}>{demo}</PaginaProjeto></StrictMode>)
}
