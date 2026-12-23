import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../estilo/base.css'
import '../estilo/ui.css'
import './inicio.css'
import { Rodape, Topo } from '../comum/Pagina'
import { perfil } from '../dados/perfil'
import { competencias, experiencia, formacao, idiomas, zonas } from '../dados/percurso'
import { projetos, type Projeto } from '../dados/projetos'

function Captura({ p, cedo }: { p: Projeto; cedo?: boolean }) {
  return <img src={`/capturas/${p.slug}.webp`} width={1360} height={850} alt={`Ecrã do projeto ${p.nome}`} loading={cedo ? 'eager' : 'lazy'} decoding="async" />
}

function Inicio() {
  const destaque = projetos.slice(0, 4)
  const outros = projetos.slice(4)
  const contactos = [
    perfil.email && { href: `mailto:${perfil.email}`, nome: perfil.email },
    perfil.linkedin && { href: perfil.linkedin, nome: 'LinkedIn' },
    { href: perfil.github, nome: 'GitHub' },
  ].filter((x) => !!x)
  return (
    <>
      <Topo inicio />
      <main>
        <div className="largura in-abertura">
          <div>
            <h1>{perfil.nome}</h1>
            <p className="in-funcao">Analista de dados. Construo ferramentas internas que poupam trabalho manual às equipas.</p>
            <p>Comecei como assistente administrativo e passei a analista de dados numa rede de sete concessionários, onde criei a plataforma de gestão da operação. Os projetos abaixo tratam problemas desse tipo e podem ser experimentados aqui, sem registo.</p>
            <div className="in-acoes">
              <a className="bt principal" href="#projetos">Ver os projetos</a>
              {contactos.map((c) => <a className="bt" key={c.nome} href={c.href}>{c.nome}</a>)}
            </div>
          </div>
          <dl>
            <div><dt>Última função</dt><dd>Analista de dados, Newvia Bajaj</dd></div>
            <div><dt>Formação</dt><dd>Análise e Desenvolvimento de Sistemas, em curso</dd></div>
            <div><dt>Onde procuro trabalho</dt><dd>{zonas}</dd></div>
            <div><dt>Idiomas</dt><dd>{idiomas}</dd></div>
          </dl>
        </div>

        <section className="in-projetos" id="projetos" aria-labelledby="t-projetos">
          <div className="largura">
            <h2 id="t-projetos">Projetos</h2>
            <p className="in-sub">Dez ferramentas para problemas comuns nas empresas. Todas funcionam com dados fictícios e correm no próprio navegador.</p>
            <div className="in-destaques">
              {destaque.map((p, i) => (
                <article key={p.slug}>
                  <a className="in-img" href={`/projetos/${p.slug}/`} tabIndex={-1} aria-hidden="true"><Captura p={p} cedo={i === 0} /></a>
                  <div>
                    <h3><a href={`/projetos/${p.slug}/`}>{p.nome}</a></h3>
                    <p>{p.resumo}</p>
                    <p className="in-ferramenta">{p.ferramenta}</p>
                    <a className="bt" href={`/projetos/${p.slug}/`} aria-label={`Experimentar ${p.nome}`}>Experimentar</a>
                  </div>
                </article>
              ))}
            </div>
            <ul className="in-lista">
              {outros.map((p) => (
                <li key={p.slug}>
                  <div className="in-img"><Captura p={p} /></div>
                  <h3><a href={`/projetos/${p.slug}/`}>{p.nome}</a></h3>
                  <p>{p.resumo}</p>
                  <p className="in-ferramenta">{p.ferramenta}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="largura in-seccao" id="percurso" aria-labelledby="t-percurso">
          <h2 id="t-percurso">Percurso</h2>
          <div>
            <ol className="in-tempo">
              {experiencia.map((e) => (
                <li key={e.onde}>
                  <span>{e.quando}</span>
                  <div><h3>{e.funcao}</h3><p>{e.onde}</p>{e.pontos.length > 0 && <ul>{e.pontos.map((x) => <li key={x}>{x}</li>)}</ul>}</div>
                </li>
              ))}
            </ol>
            <h3 className="in-meio">Formação</h3>
            <ol className="in-tempo">
              {formacao.map((f) => <li key={f.nome}><span>{f.quando}</span><div><h4>{f.nome}</h4><p>{f.onde}</p></div></li>)}
            </ol>
          </div>
        </section>

        <section className="largura in-seccao" aria-labelledby="t-comp">
          <h2 id="t-comp">Competências</h2>
          <div className="in-comp">
            {competencias.map((c) => <div key={c.area}><h3>{c.area}</h3><ul>{c.itens.map((i) => <li key={i}>{i}</li>)}</ul></div>)}
          </div>
        </section>

        <section className="largura in-seccao" id="contacto" aria-labelledby="t-contacto">
          <h2 id="t-contacto">Contacto</h2>
          <div>
            <p>Procuro trabalho nas áreas administrativa, operacional, de dados e de tecnologia, em {zonas}.</p>
            <div className="in-acoes">{contactos.map((c) => <a className="bt" key={c.nome} href={c.href}>{c.nome}</a>)}</div>
          </div>
        </section>
      </main>
      <Rodape />
    </>
  )
}

createRoot(document.getElementById('raiz')!).render(<StrictMode><Inicio /></StrictMode>)
