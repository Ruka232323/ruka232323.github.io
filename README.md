# Portfólio de Willyam Victor

Seis projetos que abrem direto no navegador: um jogo 3D, um gerador de mundos, um painel de dados, um quadro de tarefas, uma bateria eletrônica e a API que sustenta o quadro. O site tem versão em português e em inglês.

**No ar: [dythrax.github.io](https://dythrax.github.io/)**

> **In short:** six browser projects (a 3D game, a world generator, a live data dashboard, a task board, a drum machine and the API behind the board), written in TypeScript. The same Hono API runs on Node and inside a Service Worker, so the public site needs no server. The site has an English version; use the language switch at the top of any page.

## Projetos

| Projeto | O que é | Código |
| --- | --- | --- |
| [Cinzas](https://dythrax.github.io/projetos/cinzas/) | Jogo 3D de sobrevivência em ondas, com three.js | [`src/projects/cinzas`](src/projects/cinzas) |
| [Relevo](https://dythrax.github.io/projetos/relevo/) | Gerador de mundos: uma semente vira continentes, rios e biomas, com download em PNG | [`src/projects/relevo`](src/projects/relevo) |
| [Câmbio e tempo](https://dythrax.github.io/projetos/painel/) | Cotações e previsão do tempo de fontes públicas | [`src/projects/painel`](src/projects/painel) |
| [Quadro](https://dythrax.github.io/projetos/quadro/) | Quadro de tarefas que grava por uma API | [`src/projects/quadro`](src/projects/quadro) |
| [Compasso](https://dythrax.github.io/projetos/compasso/) | Bateria eletrônica e sintetizador, com o ritmo guardado no link | [`src/projects/compasso`](src/projects/compasso) |
| [API do portfólio](https://dythrax.github.io/projetos/api/) | Documentação e console da API usada pelo Quadro | [`server`](server) |

## Arquitetura

O site é estático e cada projeto é uma página própria, montada pelo Vite. A API é escrita uma vez, em [`server/app.ts`](server/app.ts), e não sabe onde está rodando: o armazenamento entra como parâmetro.

```mermaid
flowchart LR
  P[Quadro e console da API] -->|/api/v1| SW[Service Worker]
  P -.->|sem Service Worker| L[A própria página]
  SW --> A[server/app.ts]
  L --> A
  N[npm run api, em Node] --> A
  A --> I[(IndexedDB, no navegador)]
  A --> J[(Arquivo JSON, no Node)]
```

- **No site publicado**, um Service Worker intercepta `/api/` e responde com a aplicação Hono, gravando em IndexedDB. Se o navegador não oferece Service Worker, a página chama a mesma aplicação diretamente.
- **Em Node**, `npm run api` serve as mesmas rotas em `127.0.0.1:8787` e grava em `.data/tarefas.json`.
- O contrato fica em `/api/v1/openapi.json`. Um teste confere se ele documenta exatamente as rotas registradas.

## Como rodar

Precisa do Node 22.12 ou mais novo.

```sh
npm ci
npm run dev       # site em modo de desenvolvimento
npm run api       # só a API, em Node

npm run build     # site e Service Worker em dist/
npm run preview   # serve dist/ em http://localhost:4173
```

## Testes

```sh
npm run typecheck
npm test                           # regras, dados e API, sem navegador
npm run build && npm run test:e2e  # páginas em tela grande e de celular
```

Os testes no navegador usam o Edge no Windows e o Chrome nos outros sistemas. Para usar o Chromium do Playwright, rode `npx playwright install chromium` e defina `CANAL=chromium`. Eles também procuram falhas sérias de acessibilidade com o axe e rolagem lateral em telas de 320 px. As fontes externas do painel são simuladas.

## Publicação

Cada push na `main` aciona [`publicar.yml`](.github/workflows/publicar.yml). Tipos, testes de unidade e build com testes no navegador rodam em paralelo, e o GitHub Pages só recebe o site se todos passarem. A pasta publicada é a mesma que passou nos testes, sem novo build. No fim, um script confere o site no ar:

```sh
node scripts/verificar-publicacao.mjs https://dythrax.github.io/
```

## Decisões

- **Regras separadas da tela.** A simulação do Cinzas, a geração do Relevo e o agendamento do Compasso são funções sem DOM, testadas em Node.
- **Passo fixo no jogo.** A partida avança em passos de 1/60 de segundo, então as mesmas entradas e a mesma semente produzem a mesma partida.
- **Dados externos são validados.** As respostas das fontes públicas passam por um esquema do zod. Se uma fonte cair, o painel usa a última leitura guardada e mostra a data dela.
- **Conflitos aparecem.** Alterar ou excluir uma tarefa exige `If-Match` com a versão conhecida. Se outra aba mudou a tarefa antes, a API recusa a gravação e devolve a versão atual.
- **Rede primeiro nas páginas.** O Service Worker busca as páginas na rede e usa a cópia guardada sem conexão. Só os arquivos com hash no nome vêm primeiro do cache.

## Limites

- No site público, as tarefas ficam no navegador de cada visitante. Não há conta, sincronização nem dados compartilhados, e limpar os dados do site apaga tudo.
- A API aceita até 500 tarefas e corpos de até 16 KB. Ela não tem autenticação; em Node, atende só a própria máquina.
- O armazenamento em arquivo foi feito para um único processo.
- O Cinzas precisa de WebGL 2.
- As cotações são referências diárias, não preços de negociação.

## Como foi feito

O desenvolvimento contou com agentes de IA na pesquisa, no código, nos testes e na revisão. As notas técnicas estão em [`docs/PESQUISA.md`](docs/PESQUISA.md).

## Créditos e licença

Cotações do [Frankfurter](https://frankfurter.dev/). Previsão do tempo e busca de cidades do [Open-Meteo](https://open-meteo.com/). Fonte [Archivo](https://github.com/Omnibus-Type/Archivo), sob a SIL Open Font License 1.1.

O código deste repositório está sob a [licença MIT](LICENSE).
