import { Auditor } from './auditoria'
import { fluxoSaft, gerarSaft, paraBytes } from './gerador'
import { ErroLeitura, LeitorSaft, lerFluxo } from './leitor'
import type { Pedido, Resposta } from './mensagens'

const enviar = (r: Resposta) => self.postMessage(r)

self.onmessage = async ({ data }: MessageEvent<Pedido>) => {
  try {
    if (data.tipo === 'descarregar') {
      enviar({ tipo: 'ficheiro', blob: new Blob([...gerarSaft({ comErros: data.comErros })].map(paraBytes), { type: 'application/xml' }) })
      return
    }
    const inicio = performance.now()
    const auditor = new Auditor()
    const leitor = new LeitorSaft(auditor)
    const total = data.tipo === 'auditar' ? data.ficheiro.size : 0
    let bytes = 0, ultimo = inicio
    await lerFluxo(data.tipo === 'auditar' ? data.ficheiro.stream() : fluxoSaft({ comErros: data.comErros }), leitor, (lidos) => {
      bytes = lidos
      const agora = performance.now()
      if (agora - ultimo < 100) return
      ultimo = agora
      enviar({ tipo: 'progresso', lidos, total, documentos: auditor.documentosLidos })
    })
    enviar({ tipo: 'fim', resultado: auditor.terminar(leitor.ignorados), bytes, ms: performance.now() - inicio })
  } catch (e) {
    enviar({ tipo: 'erro', mensagem: e instanceof ErroLeitura ? e.message : 'Não foi possível ler o ficheiro. Confirme que é um SAF-T (PT) em XML.' })
  }
}
