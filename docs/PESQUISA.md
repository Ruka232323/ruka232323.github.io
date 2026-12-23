# Pesquisa técnica

Data: 23/12/2026. **[V]** = testado aqui ou lido na fonte oficial. **[NV]** = não verificado, ou apoiado só em fonte secundária.

## 1. APIs públicas (sem chave)

Testadas com `curl` e `Origin: https://example.com`. As recomendadas responderam 200 com `access-control-allow-origin: *` **[V]**.

| Uso | URL testada | Resposta (trecho) | Limites e termos |
|---|---|---|---|
| Câmbio atual | `https://api.frankfurter.dev/v2/rates?base=USD&quotes=BRL,EUR` | `[{"date":"2026-12-23","base":"USD","quote":"BRL","rate":5.6609}]` | Sem cota, com rate limit contra abuso; sem SLA; cache incentivado; atribuição opcional |
| Câmbio, série | `https://api.frankfurter.dev/v2/rates?base=USD&quotes=BRL&from=2026-12-15` | mesma lista, uma linha por dia, fins de semana incluídos | idem |
| Câmbio, só BCE | `https://api.frankfurter.dev/v2/providers/ecb/rates?base=USD&quotes=BRL` | mesma lista | idem, mais termos do BCE |
| Clima | `https://api.open-meteo.com/v1/forecast?latitude=-23.55&longitude=-46.63&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3` | `{"current":{"time":"2026-12-23T17:15","temperature_2m":31.0,"weather_code":3},"daily":{"time":[...]}}` | Uso não comercial; por IP: 600/min, 5.000/h, 10.000/dia; CC BY 4.0 |
| Geocodificação | `https://geocoding-api.open-meteo.com/v1/search?name=Curitiba&count=2&language=pt&format=json` | `{"results":[{"name":"Curitiba","latitude":-25.42778,"longitude":-49.27306,"country_code":"BR","admin1":"Paraná"}]}` | Dados GeoNames, CC BY 4.0 |
| Elevação (extra) | `https://api.open-meteo.com/v1/elevation?latitude=-22.95,-22.91&longitude=-43.21,-43.17` | `{"elevation":[462.0,5.0]}` | Cada ponto conta: 2 pontos custaram 2 no `X-RateLimit-Cost` |

- Atribuição exigida: "Weather data by Open-Meteo.com", com link, junto dos dados. Creditar também o GeoNames.
- Frankfurter `/v1/latest?base=USD&symbols=BRL,EUR` funciona, com outro formato (`{"rates":{"BRL":5.652}}`). A v1 está obsoleta, sem data de desligamento. O domínio `.app` responde 301, sem CORS na resposta de redirecionamento: não usar.
- São taxas de referência diárias, não cotação em tempo real. A interface deve mostrar a data.

Alternativas testadas **[V]**:
- `https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL`: intradiária, CORS `*`, cache de 5 min, números como string (`"bid":"5.6465"`). A documentação cita limite de 100 para requisições não autenticadas; período não confirmado **[NV]**.
- `https://open.er-api.com/v6/latest/USD`: diária, CORS `*`, atribuição obrigatória.
- Nominatim: CORS `*`, mas deu 403 com User-Agent `Mozilla/5.0` e 200 com o padrão do curl. Máximo de 1 req/s e autocomplete proibido. Evitar.

Fontes: [Frankfurter](https://frankfurter.dev/), [termos](https://open-meteo.com/en/terms) e [licença Open-Meteo](https://open-meteo.com/en/licence), [AwesomeAPI](https://docs.awesomeapi.com.br/api-de-moedas), [ExchangeRate-API](https://www.exchangerate-api.com/docs/free), [política Nominatim](https://operations.osmfoundation.org/policies/nominatim/).

## 2. Hono em Service Worker

- No Hono 5, `hono/service-worker` virou o pacote **`@hono/service-worker`** (1.0.1) e `app.fire()` foi removido **[V]**. Outras quebras: só ESM, Node >= 22.12, `c.req.json()` retorna `unknown`, `app.mount()` removido.
- Forma testada (Vite, build IIFE, Edge via Playwright em localhost, sob `/repo/`) **[V]**:

```ts
import { handle } from '@hono/service-worker'
const responder = handle(app, { fetch: undefined })
self.addEventListener('install', () => { self.skipWaiting() })
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()) })
self.addEventListener('fetch', (e) => {
  if (new URL(e.request.url).pathname.startsWith(PREFIXO_API)) responder(e)
})
```

O mesmo `app` respondeu em Node com `serve({ fetch: app.fetch, port })` de `@hono/node-server`.

Armadilhas:
1. **404 vai para a rede.** Por padrão, `handle()` repassa todo 404 do Hono ao `fetch`; no Pages isso devolve HTML em vez do JSON da API. `{ fetch: undefined }` resolve **[V]**. `fire(app)` tem o mesmo padrão e intercepta todas as requisições do escopo **[V, código do pacote]**.
2. **Primeira carga.** Antes do controle, a API devolve o 404 do servidor. Após `serviceWorker.ready`, `controller` ainda era nulo no teste; foi preciso esperar `controllerchange` **[V]**.
3. **Recarga forçada (Ctrl+Shift+R).** A página fica sem `controller` e a API dá 404 **[V]**. Prever plano B: chamar `app.fetch(request)` na própria página, ou recarregar. Esperar `controllerchange` sem tempo limite pode travar.
4. **Escopo.** Registrar com escopo acima da pasta do `sw.js` dá `SecurityError` **[V]**. O Pages não permite definir cabeçalhos próprios, logo não há `Service-Worker-Allowed` **[NV]**. Colocar `sw.js` na raiz do site e usar `import.meta.env.BASE_URL`.
5. **Build separado.** Com o SW como entrada junto do site, o Vite gerou `import` em `sw.js`, o que exige `type: 'module'` **[V]**. Firefox só aceita isso desde a versão 147 ([caniuse](https://caniuse.com/mdn-api_serviceworker_ecmascript_modules)). Um build próprio em `iife`, com nome fixo sem hash, evita o problema: 101 kB, 31 kB gzip com Hono e zod **[V]**.
6. **Atualização.** O Pages serve com `Cache-Control: max-age=600` **[V]**. Registrar com `updateViaCache: 'none'`. Não colocar HTML em cache no SW.
7. **Estado.** O navegador encerra o SW ocioso; memória se perde. Guardar o kanban em IndexedDB, não em variável (`localStorage` não existe no SW) **[NV aqui, comportamento padrão]**.
8. Service Worker exige HTTPS ou localhost, e pode faltar em navegação privada ou navegadores embutidos, como o do app do LinkedIn **[NV]**. O plano B do item 3 cobre isso.

Fontes: [guia Hono](https://hono.dev/docs/getting-started/service-worker), [notas do Hono 5](https://github.com/honojs/hono/releases/tag/v5.0.0).

## 3. Versões (npm view) [V]

| Pacote | Versão | Restrição relevante |
|---|---|---|
| vite | 8.4.5 | Node ^20.19 ou >=22.12 |
| react / react-dom | 19.3.1 | manter iguais |
| typescript | 7.1.2 | |
| @vitejs/plugin-react | 6.4.0 | só Vite 8 |
| three / @types/three | 0.188.0 | manter iguais |
| hono | 5.0.5 | Node >=22.12 |
| @hono/service-worker | 1.0.1 | hono >=4.13.9 ou 5 |
| @hono/node-server | 2.1.13 | hono 4 ou 5 |
| @hono/zod-validator | 0.9.2 | zod 3.25+ ou 4 |
| zod | 4.6.7 | |
| motion | 15.0.3 | React 18 ou 19 |
| vitest | 5.1.2 | Node ^22.12, ^24 ou >=26; Vite 6.4+ |
| @playwright/test | 1.66.1 | Node >=20 |
| @axe-core/playwright | 4.14.1 | Node >=22.12 |
| @fontsource-variable/archivo | 5.3.1 | |

Nenhum conflito: a instalação com `--strict-peer-deps` passou. Mínimo comum: **Node 22.12**; 23 e 25 ficam fora por causa do vitest. O TypeScript 7 checou sem erros um exemplo pequeno com Hono, zod e SW; não foi testado com React nem three.

## 4. Referências

| Site | O que funciona | Como adaptar sem copiar |
|---|---|---|
| [Bruno Simon](https://bruno-simon.com) **[V]** | Mundo 3D jogável, com toque, mapa, reset e opção de qualidade | Manter toque e qualidade ajustável; o conteúdo não pode depender do 3D |
| [Brittany Chiang](https://brittanychiang.com) **[V]** | Leitura rápida: cargo, experiência, projetos com tags e link para pular ao conteúdo | Lista de projetos em HTML ao lado do mapa, sem repetir o layout |
| [earth.nullschool](https://earth.nullschool.net/about) **[V]** | Dado real como imagem principal, camadas e atalhos de teclado | Camadas do relevo ligáveis e fonte do dado visível |
| [Peak Map](https://github.com/anvaka/peak-map) **[V]** (MIT) | Relevo reduzido a linhas em canvas 2D | Alternativa leve ao WebGL no celular |
| [Red Blob Games](https://www.redblobgames.com/maps/terrain-from-noise/) **[V]** | Ensina ruído, oitavas, redistribuição e biomas com controles ao vivo | Base do gerador de mundos: cada parâmetro com efeito imediato |
| [three-geo](https://github.com/w3reality/three-geo) **[NV, só busca]** | Relevo real e curvas de nível em three.js | Referência técnica; relevo procedural dispensa serviço de mapas |

## 5. Recrutadores e LinkedIn

- [Pesquisa Profy.dev](https://dev.to/profydev/this-survey-among-60-hiring-managers-reveals-don-t-waste-your-time-on-a-react-portfolio-website-17ge), 60+ gestores, amostra pequena e autor com interesse no tema: o site pesa pouco e um site ruim pode prejudicar; código no GitHub vale mais; README próprio e 1 ou 2 aplicações completas (estado, API, formulários) contam mais que site estático.
- Relatos secundários **[NV]**: triagem em segundos a poucos minutos; valorizam navegação simples, celular e explicação de problema, papel e resultado; rejeitam links quebrados e barras de porcentagem de habilidade.
- Implicação (nossa): nome, cargo, contato e projetos visíveis sem esperar o 3D; cada projeto com demo, código, decisões e limites. Não inventar métricas nem experiência.

Prévia no LinkedIn ([ajuda oficial](https://www.linkedin.com/help/linkedin/answer/a521928)) **[V]**:
- `og:title`, `og:description`, `og:image` e `og:url`, com URLs absolutas.
- Imagem de no mínimo **1200 x 627**, proporção 1,91:1, até 5 MB. Abaixo de 401 px de largura vira miniatura. Usar PNG ou JPG, não SVG **[NV]**.
- As tags devem estar no HTML estático de cada página; não contar com JavaScript no robô **[NV]**. Após mudar, renovar pelo [Post Inspector](https://www.linkedin.com/post-inspector/) **[NV]**.

## 6. GitHub Pages

[Limites](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) **[V]**: site até 1 GB; repositório recomendado até 1 GB; 100 GB/mês de banda (flexível); deploy até 10 min; 10 builds/h, que não vale para workflow próprio do Actions. Proibido para e-commerce, SaaS e transações sensíveis. Na conta gratuita o repositório precisa ser público **[NV]**.

Publicação **[V]**: Settings > Pages > Source > **GitHub Actions**. Últimas versões: `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0, `actions/configure-pages` v6.0.0, `actions/upload-pages-artifact` v5.0.1, `actions/deploy-pages` v5.0.1. O [guia do Vite](https://vite.dev/guide/static-deploy) traz o workflow pronto, com actions fixadas por SHA.

- Permissões: `contents: read`, `pages: write`, `id-token: write`; ambiente `github-pages`.
- `base: '/<REPO>/'` para site de projeto; `'/'` só em `<usuario>.github.io` ou domínio próprio.
- `upload-pages-artifact` exclui arquivos iniciados por ponto, salvo `include-hidden-files: true` **[V]**.
