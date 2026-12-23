import { jaroWinkler } from './semelhanca'
import { semAcentos } from './tipos'

/** Sedes de concelho mais frequentes em moradas. Fora desta lista, a localidade fica como está. */
export const LOCALIDADES = 'Abrantes,Águeda,Albufeira,Alcobaça,Almada,Amadora,Amarante,Anadia,Aveiro,Barcelos,Barreiro,Beja,Braga,Bragança,Caldas da Rainha,Cantanhede,Cascais,Castelo Branco,Chaves,Coimbra,Condeixa-a-Nova,Covilhã,Elvas,Entroncamento,Espinho,Esposende,Estarreja,Évora,Fafe,Faro,Felgueiras,Figueira da Foz,Fundão,Funchal,Gondomar,Guarda,Guimarães,Ílhavo,Lagos,Lamego,Leiria,Lisboa,Loulé,Loures,Lousã,Mafra,Maia,Marinha Grande,Matosinhos,Mealhada,Mirandela,Moita,Montemor-o-Velho,Montijo,Nazaré,Odivelas,Oeiras,Olhão,Oliveira de Azeméis,Oliveira do Bairro,Ovar,Paços de Ferreira,Palmela,Paredes,Penafiel,Peniche,Pombal,Ponta Delgada,Ponte de Lima,Portalegre,Portimão,Porto,Póvoa de Varzim,Rio Maior,Santa Maria da Feira,Santarém,Santo Tirso,São João da Madeira,Seia,Seixal,Sesimbra,Setúbal,Silves,Sines,Sintra,Soure,Tavira,Tomar,Tondela,Torres Novas,Torres Vedras,Trofa,Vagos,Valongo,Viana do Castelo,Vila do Conde,Vila Franca de Xira,Vila Nova de Famalicão,Vila Nova de Gaia,Vila Real,Viseu'.split(',')

const chave = (s: string) => semAcentos(s).toLowerCase().replace(/[^a-z]+/g, ' ').trim()
const porChave = new Map(LOCALIDADES.map((l) => [chave(l), l]))
const ABREVIATURAS: Record<string, string> = { 'v n gaia': 'Vila Nova de Gaia', 'vila n gaia': 'Vila Nova de Gaia', 'v n famalicao': 'Vila Nova de Famalicão', 'fig foz': 'Figueira da Foz', 'fig da foz': 'Figueira da Foz', 'f foz': 'Figueira da Foz', lx: 'Lisboa', 's joao da madeira': 'São João da Madeira', 'v castelo': 'Viana do Castelo', 'c branco': 'Castelo Branco' }
const memoria = new Map<string, string | null>()

/** Devolve o nome oficial, ou null se não houver um candidato claro. */
export function reconhecerLocalidade(texto: string): string | null {
  const c = chave(texto)
  if (!c) return null
  const direto = porChave.get(c) ?? ABREVIATURAS[c]
  if (direto) return direto
  const antes = memoria.get(c)
  if (antes !== undefined) return antes
  let melhor = '', nota = 0, segunda = 0
  if (c.length >= 4) for (const [k, l] of porChave) {
    const s = jaroWinkler(c, k)
    if (s > nota) { segunda = nota; nota = s; melhor = l } else if (s > segunda) segunda = s
  }
  // Exige semelhança alta e distância para o segundo, para não trocar Moita por Mafra.
  const r = nota >= 0.92 && nota - segunda >= 0.03 ? melhor : null
  if (memoria.size > 5000) memoria.clear()
  memoria.set(c, r)
  return r
}
