import type { Txt } from '../lib/i18n'

export type Slug = 'cinzas' | 'relevo' | 'painel' | 'quadro' | 'compasso' | 'api'
export interface Projeto {
  slug: Slug
  nome: Txt
  /** Uma frase: o que a pessoa faz ali. */
  resumo: Txt
  /** O problema técnico interessante e como foi resolvido. */
  desafio: Txt
  /** O que não faz ou onde está o limite. */
  limite: Txt
  tecs: string[]
  area: Txt
  /** Posição no mapa do início, de 0 a 1 (x: oeste-leste, y: norte-sul). */
  mapa: [number, number]
}

export const projetos: Projeto[] = [
  {
    slug: 'cinzas',
    nome: { pt: 'Cinzas', en: 'Cinders' },
    resumo: { pt: 'Jogo 3D de sobrevivência que abre direto no navegador: desvie, atire e escolha melhorias a cada onda.', en: 'A 3D survival game that opens right in the browser: dodge, shoot and pick upgrades between waves.' },
    desafio: { pt: 'As regras do jogo ficam separadas do desenho e avançam em passos fixos. Assim a partida se comporta igual em telas de 60 ou 144 Hz e pode ser testada sem placa de vídeo. Os inimigos usam malhas instanciadas, então dezenas deles custam uma única chamada de desenho.', en: 'Game rules are separate from rendering and advance in fixed steps, so a run behaves the same at 60 or 144 Hz and can be tested without a GPU. Enemies use instanced meshes, so dozens of them cost a single draw call.' },
    limite: { pt: 'Precisa de WebGL 2. O recorde fica só no seu navegador.', en: 'Needs WebGL 2. Your best score stays in your browser only.' },
    tecs: ['TypeScript', 'three.js', 'WebGL', 'React'],
    area: { pt: 'Jogo 3D', en: '3D game' },
    mapa: [0.73, 0.3],
  },
  {
    slug: 'relevo',
    nome: { pt: 'Relevo', en: 'Relief' },
    resumo: { pt: 'Gerador de mundos: uma semente vira continentes, rios e biomas, prontos para baixar em PNG.', en: 'A world generator: one seed becomes continents, rivers and biomes, ready to download as a PNG.' },
    desafio: { pt: 'Ruído em camadas define altitude e umidade; os rios descem pelo relevo até o mar. Tudo é calculado em um Web Worker para a página não travar, e a mesma semente sempre produz o mesmo mundo.', en: 'Layered noise sets elevation and moisture, then rivers run downhill to the sea. It all runs in a Web Worker so the page never freezes, and the same seed always gives the same world.' },
    limite: { pt: 'É um modelo visual, não uma simulação geológica.', en: 'It is a visual model, not a geological simulation.' },
    tecs: ['TypeScript', 'Web Workers', 'Canvas', 'React'],
    area: { pt: 'Geração procedural', en: 'Procedural generation' },
    mapa: [0.45, 0.24],
  },
  {
    slug: 'painel',
    nome: { pt: 'Câmbio e tempo', en: 'Rates and weather' },
    resumo: { pt: 'Painel com cotações e previsão do tempo de fontes públicas, consultadas na hora.', en: 'A dashboard of exchange rates and weather forecasts, fetched live from public sources.' },
    desafio: { pt: 'Cada resposta externa é validada antes de chegar à tela. Se uma fonte cair, o resto do painel continua, e a última leitura guardada aparece com a data em que foi feita.', en: 'Every external response is validated before it reaches the screen. If one source fails the rest keeps working, and the last saved reading is shown with its date.' },
    limite: { pt: 'As cotações são referências diárias, não preços de negociação.', en: 'Rates are daily references, not trading prices.' },
    tecs: ['React', 'TypeScript', 'SVG', 'zod'],
    area: { pt: 'Dados ao vivo', en: 'Live data' },
    mapa: [0.86, 0.56],
  },
  {
    slug: 'quadro',
    nome: { pt: 'Quadro', en: 'Board' },
    resumo: { pt: 'Quadro de tarefas com arrastar e soltar, uso completo pelo teclado e dados salvos por uma API.', en: 'A task board with drag and drop, full keyboard use and data saved through an API.' },
    desafio: { pt: 'A tela responde na hora e confirma com a API depois; se a gravação falhar, a mudança volta atrás e avisa. Cada tarefa tem uma versão, que impede duas abas de sobrescreverem o trabalho uma da outra.', en: 'The screen responds at once and confirms with the API afterwards; if saving fails, the change rolls back and says so. Each task carries a version, which stops two tabs from overwriting each other.' },
    limite: { pt: 'Nesta demonstração as tarefas ficam no seu navegador e não são compartilhadas.', en: 'In this demo your tasks stay in your browser and are not shared.' },
    tecs: ['React', 'TypeScript', 'Hono', 'IndexedDB'],
    area: { pt: 'Aplicação completa', en: 'Full-stack app' },
    mapa: [0.6, 0.7],
  },
  {
    slug: 'compasso',
    nome: { pt: 'Compasso', en: 'Downbeat' },
    resumo: { pt: 'Bateria eletrônica e sintetizador: monte um ritmo, ajuste o andamento e compartilhe por link.', en: 'A drum machine and synth: build a beat, set the tempo and share it with a link.' },
    desafio: { pt: 'O relógio do JavaScript atrasa quando a página está ocupada. Por isso as notas são agendadas um pouco à frente no relógio de áudio, que é preciso. Nenhum som é gravado: tudo é sintetizado na hora.', en: 'JavaScript timers drift when the page is busy, so notes are scheduled slightly ahead on the precise audio clock. No samples are used: every sound is synthesised live.' },
    limite: { pt: 'O som só começa depois de um toque, por regra dos navegadores.', en: 'Sound only starts after a tap, as browsers require.' },
    tecs: ['TypeScript', 'Web Audio', 'React'],
    area: { pt: 'Áudio interativo', en: 'Interactive audio' },
    mapa: [0.37, 0.58],
  },
  {
    slug: 'api',
    nome: { pt: 'API do portfólio', en: 'Portfolio API' },
    resumo: { pt: 'A API por trás do Quadro, com documentação e um console para fazer chamadas de verdade.', en: 'The API behind the Board, with documentation and a console for making real calls.' },
    desafio: { pt: 'O mesmo código roda em Node e dentro de um Service Worker. No site público, o navegador faz o papel de servidor: a API responde sem hospedagem paga e continua funcionando sem internet.', en: 'The same code runs on Node and inside a Service Worker. On the public site the browser plays the server: the API answers with no paid hosting and keeps working offline.' },
    limite: { pt: 'Como roda no seu navegador, cada visitante tem os próprios dados.', en: 'Because it runs in your browser, each visitor has their own data.' },
    tecs: ['Hono', 'TypeScript', 'zod', 'Service Worker', 'OpenAPI', 'Node.js'],
    area: { pt: 'Backend', en: 'Backend' },
    mapa: [0.76, 0.84],
  },
]

export const projeto = (slug: Slug) => projetos.find((p) => p.slug === slug)!
