declare module 'virtual:precache' {
  /** Muda a cada build diferente do site. */
  export const versao: string
  /** Caminhos do Quadro e da API, com tudo de que dependem. */
  export const arquivos: string[]
}
