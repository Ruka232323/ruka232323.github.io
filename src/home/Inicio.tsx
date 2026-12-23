import { useEffect, useState } from 'react'
import { SeletorIdioma, useIdioma, type Txt } from '../lib/i18n'
import { projetos, type Projeto, type Slug } from '../data/projetos'
import { perfil } from '../data/perfil'
import { Mapa } from './Mapa'
import { Miniatura } from './Miniaturas'

const repo = (caminho: string) => `${perfil.repositorio}/tree/main/${caminho}`
const codigo = (s: Slug) => repo(s === 'api' ? 'server' : `src/projects/${s}`)

const SECOES: { id: string; nome: Txt }[] = [
  { id: 'projetos', nome: { pt: 'Projetos', en: 'Projects' } },
  { id: 'como', nome: { pt: 'Como trabalho', en: 'How I work' } },
  { id: 'tecnologias', nome: { pt: 'Tecnologias', en: 'Technologies' } },
  { id: 'contato', nome: { pt: 'Contato', en: 'Contact' } },
]

const PRINCIPIOS: { titulo: Txt; texto: Txt; link: Txt; href: string }[] = [
  {
    titulo: { pt: 'Dados de fora só entram depois de conferidos', en: 'Outside data is checked before it gets in' },
    texto: { pt: 'Respostas de APIs públicas passam por um esquema do zod. Se o formato mudar ou a fonte cair, a tela avisa em vez de mostrar um valor errado.', en: 'Responses from public APIs go through a zod schema. If the format changes or the source fails, the screen says so instead of showing a wrong value.' },
    link: { pt: 'Abrir Câmbio e tempo', en: 'Open Rates and weather' }, href: '/projetos/painel/',
  },
  {
    titulo: { pt: 'O teclado chega a todo lugar', en: 'The keyboard reaches everything' },
    texto: { pt: 'Os pontos do mapa no topo são links comuns: a tecla Tab passa por eles. Com a redução de movimento ligada no sistema, o relevo fica parado. O axe procura falhas de acessibilidade nos testes desta página.', en: 'The points on the map above are ordinary links, so Tab moves through them. With reduced motion turned on in your system, the terrain stays still. The tests for this page run axe to look for accessibility problems.' },
    link: { pt: 'Ver os testes desta página', en: 'View the tests for this page' }, href: `${perfil.repositorio}/blob/main/tests/e2e/inicio.spec.ts`,
  },
  {
    titulo: { pt: 'Regras que dá para testar sem abrir a tela', en: 'Rules that can be tested without a screen' },
    texto: { pt: 'Geração de mundos, ritmo e API têm a lógica separada da interface. Os testes automáticos verificam essa parte direto, sem navegador.', en: 'World generation, rhythm and the API keep their logic apart from the interface. Automated tests check that part directly, with no browser.' },
    link: { pt: 'Ver os testes de unidade', en: 'View the unit tests' }, href: repo('tests/unit'),
  },
  {
    titulo: { pt: 'Infraestrutura sem mensalidade', en: 'Infrastructure with no monthly bill' },
    texto: { pt: 'O site é feito de arquivos estáticos no GitHub Pages. A API roda no seu navegador, dentro de um Service Worker, então não há servidor para pagar nem para cair.', en: 'The site is a set of static files on GitHub Pages. The API runs in your browser, inside a Service Worker, so there is no server to pay for or to go down.' },
    link: { pt: 'Abrir a API do portfólio', en: 'Open the Portfolio API' }, href: '/projetos/api/',
  },
]

/** As de testes não aparecem nos projetos porque servem ao repositório inteiro. */
const FERRAMENTAS = ['Vite', 'Vitest', 'Playwright', 'axe-core']
const GRUPOS: { nome: Txt; tecs: string[] }[] = [
  { nome: { pt: 'Linguagem e interface', en: 'Language and interface' }, tecs: ['TypeScript', 'React'] },
  { nome: { pt: 'Gráficos e som', en: 'Graphics and sound' }, tecs: ['three.js', 'WebGL', 'Canvas', 'SVG', 'Web Audio'] },
  { nome: { pt: 'Dados e servidor', en: 'Data and server' }, tecs: ['Hono', 'Node.js', 'OpenAPI', 'zod', 'IndexedDB', 'Service Worker', 'Web Workers'] },
]
const conhecidas = new Set(GRUPOS.flatMap((g) => g.tecs))
GRUPOS[2]!.tecs.push(...new Set(projetos.flatMap((p) => p.tecs).filter((x) => !conhecidas.has(x))))

function Item({ p }: { p: Projeto }) {
  const { t } = useIdioma()
  return (
    <article className={`projeto p-${p.slug}`} aria-labelledby={`p-${p.slug}`}>
      <a className="projeto-img" href={`/projetos/${p.slug}/`} tabIndex={-1} aria-hidden="true"><Miniatura slug={p.slug} /></a>
      <div className="projeto-cab">
        <h3 id={`p-${p.slug}`}><a href={`/projetos/${p.slug}/`}>{t(p.nome)}</a></h3>
        <p className="area">{t(p.area)}</p>
        <p className="resumo">{t(p.resumo)}</p>
      </div>
      <div className="projeto-det">
        <p>{t(p.desafio)}</p>
        <p className="tecs">{p.tecs.join(', ')}</p>
        <p className="acoes">
          <a className="botao" href={`/projetos/${p.slug}/`}>{t({ pt: 'Abrir', en: 'Open' })}<span className="so-leitor"> {t(p.nome)}</span></a>
          <a className="codigo" href={codigo(p.slug)}>{t({ pt: 'Ver o código', en: 'View the code' })}<span className="so-leitor"> {t({ pt: 'de', en: 'for' })} {t(p.nome)}</span></a>
        </p>
      </div>
    </article>
  )
}

export function Inicio() {
  const { t } = useIdioma()
  const [ativo, setAtivo] = useState<Slug | null>(null)
  const titulo = `${perfil.nome} | ${t({ pt: 'jogos, ferramentas web e APIs', en: 'games, web tools and APIs' })}`
  useEffect(() => { document.title = titulo }, [titulo])
  // O conteúdo nasce depois do HTML: refaz o salto quando o endereço já traz uma âncora.
  useEffect(() => { if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView() }, [])
  return (
    <div className="inicio">
      <a className="pular" href="#projetos">{t({ pt: 'Pular para os projetos', en: 'Skip to projects' })}</a>
      <header className="topo">
        <a className="topo-nome" href="/">{perfil.nome}</a>
        <nav aria-label={t({ pt: 'Seções', en: 'Sections' })}>
          {SECOES.map((s) => <a key={s.id} href={`#${s.id}`}>{t(s.nome)}</a>)}
        </nav>
        <SeletorIdioma />
      </header>
      <main>
        <section className="heroi" aria-labelledby="nome">
          <Mapa ativo={ativo} aoAtivar={setAtivo} />
          <div className="heroi-texto">
            <h1 id="nome"><span>Willyam</span> <span>Victor</span></h1>
            <p className="frase">{t({
              pt: 'Desenvolvo jogos, ferramentas web e APIs. Os seis projetos deste mapa abrem direto no navegador.',
              en: 'I build games, web tools and APIs. The six projects on this map open right in your browser.',
            })}</p>
            <p className="heroi-acoes">
              <a className="botao principal" href="#projetos">{t({ pt: 'Ver projetos', en: 'See projects' })}</a>
              <a className="botao" href={perfil.github}>GitHub</a>
            </p>
            <ul className="legenda" aria-label={t({ pt: 'Legenda do mapa', en: 'Map legend' })}>
              {projetos.map((p) => (
                <li key={p.slug}>
                  <a href={`/projetos/${p.slug}/`} data-ativo={ativo === p.slug || undefined}
                    onPointerEnter={() => setAtivo(p.slug)} onPointerLeave={() => setAtivo(null)} onFocus={() => setAtivo(p.slug)} onBlur={() => setAtivo(null)}>
                    <b>{t(p.nome)}</b> <span>{t(p.area)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bloco" id="projetos" aria-labelledby="t-projetos">
          <h2 id="t-projetos">{t({ pt: 'Projetos', en: 'Projects' })}</h2>
          <div className="projetos">{projetos.map((p) => <Item key={p.slug} p={p} />)}</div>
        </section>

        <section className="bloco" id="como" aria-labelledby="t-como">
          <h2 id="t-como">{t({ pt: 'Como trabalho', en: 'How I work' })}</h2>
          <p className="abre">{t({ pt: 'Quatro escolhas que dá para conferir neste site.', en: 'Four choices you can check on this site.' })}</p>
          <div className="principios">
            {PRINCIPIOS.map((x) => (
              <div key={x.href}>
                <h3>{t(x.titulo)}</h3>
                <div><p>{t(x.texto)}</p><a href={x.href}>{t(x.link)}</a></div>
              </div>
            ))}
          </div>
        </section>

        <section className="bloco" id="tecnologias" aria-labelledby="t-tec">
          <h2 id="t-tec">{t({ pt: 'Tecnologias', en: 'Technologies' })}</h2>
          <p className="abre">{t({ pt: 'O que está em uso neste repositório e onde encontrar cada item.', en: 'What this repository uses, and where to find each item.' })}</p>
          <div className="indice">
            {GRUPOS.map((g) => (
              <div key={g.nome.pt}>
                <h3>{t(g.nome)}</h3>
                <dl>
                  {g.tecs.map((tec) => {
                    const usam = projetos.filter((p) => p.tecs.includes(tec))
                    return (
                      <div key={tec}>
                        <dt>{tec}</dt>
                        <dd>{usam.length === projetos.length
                          ? t({ pt: 'em todos os projetos', en: 'in every project' })
                          : usam.map((p, i) => <span key={p.slug}>{i > 0 && ', '}<a href={`/projetos/${p.slug}/`}>{t(p.nome)}</a></span>)}</dd>
                      </div>
                    )
                  })}
                </dl>
              </div>
            ))}
            <div>
              <h3>{t({ pt: 'Testes e montagem', en: 'Testing and build' })}</h3>
              <dl>{FERRAMENTAS.map((x) => <div key={x}><dt>{x}</dt><dd>{t({ pt: 'no site inteiro', en: 'across the site' })}</dd></div>)}</dl>
            </div>
          </div>
        </section>
      </main>
      <footer className="contato" id="contato">
        <div>
          <h2>{t({ pt: 'Contato', en: 'Contact' })}</h2>
          <p>{perfil.linkedin
            ? t({ pt: 'O código de tudo o que está aqui fica no GitHub. Para conversar, use o LinkedIn.', en: 'The code for everything here is on GitHub. To talk, use LinkedIn.' })
            : t({ pt: 'O código de tudo o que está aqui fica no GitHub.', en: 'The code for everything here is on GitHub.' })}</p>
          <p className="contato-links">
            <a href={perfil.github}>GitHub</a>
            {perfil.linkedin && <a href={perfil.linkedin}>LinkedIn</a>}
          </p>
        </div>
      </footer>
    </div>
  )
}
