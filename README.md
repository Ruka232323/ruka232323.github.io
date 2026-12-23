# Portefólio de Willyam Victor

Dez ferramentas para problemas comuns nas empresas, que se podem experimentar no navegador com dados fictícios. O endereço do site está na descrição deste repositório.

| Projeto | O que faz | Tecnologia em destaque |
| --- | --- | --- |
| [CRM para várias empresas](src/projetos/crm) | Clientes e oportunidades de várias empresas, isolados na mesma base de dados | PostgreSQL com segurança por linha |
| [Análise de vendas](src/projetos/vendas) | Painel sobre centenas de milhares de vendas e explicação das variações | SQL com DuckDB |
| [Fluxos de aprovação](src/projetos/aprovacoes) | Desenho e execução de aprovações, com prazos e auditoria | React Flow e máquina de estados |
| [Gestão de garantias](src/projetos/garantias) | Pedidos de garantia, da elegibilidade ao processo em PDF | Motor de regras e pdf-lib |
| [Limpeza de ficheiros Excel](src/projetos/excel) | Correção de formatos e fusão de duplicados | ExcelJS e comparação aproximada |
| [Previsão de stock](src/projetos/stock) | Previsão da procura e proposta de encomenda | Séries temporais e Observable Plot |
| [Conciliação bancária](src/projetos/conciliacao) | Correspondência entre extrato e faturas | OFX e atribuição ótima |
| [Auditoria de SAF-T](src/projetos/saft) | Verificação do ficheiro de faturação | XML em fluxo com Web Workers |
| [Escalas de equipa](src/projetos/escalas) | Escala semanal com regras de descanso e contratos | Otimização linear com HiGHS |
| [Rotas de entrega](src/projetos/rotas) | Distribuição de entregas por carrinhas | MapLibre e otimização de rotas |

Cada página explica o problema, a solução, as decisões técnicas e os limites.

## Organização

- `src/projetos/<nome>/`: uma ferramenta por pasta. O núcleo (cálculos, regras, leitura de ficheiros) não depende da interface e é testado em separado.
- `src/comum` e `src/estilo`: estrutura das páginas e componentes partilhados.
- `src/dados`: textos da página inicial.

O site é estático. Não há servidor: os ficheiros abertos nas ferramentas são lidos no próprio navegador e não são enviados para lado nenhum.

## Desenvolvimento

Requer Node 22.12 ou superior.

```sh
npm ci
npm run dev
npm run typecheck
npm test
npm run build && npm run test:e2e
```

Os testes de navegador usam o Edge no Windows e o Chrome nos outros sistemas. Além dos percursos de cada ferramenta, verificam a acessibilidade com o axe e a leitura em ecrãs de 320 px.

As imagens da página inicial são geradas a partir das ferramentas, com `node scripts/capturas.mjs http://localhost:4173`.

## Publicação

Cada alteração na `main` corre os testes e, se todos passarem, publica no GitHub Pages ([`publicar.yml`](.github/workflows/publicar.yml)). O endereço oficial é calculado a partir do dono do repositório.

## Licença

Código sob a [licença MIT](LICENSE). Mapas do [OpenFreeMap](https://openfreemap.org), com dados do OpenStreetMap.
