import { linhaAbonada } from '@/lib/vale-abono'
import { formatDate } from '@/lib/utils'
import type { Vale } from '@/types'

export interface MensagemColaborador {
  nome: string
  mensagem: string
}

// Monta a mensagem padrão (pra copiar e mandar no WhatsApp) avisando cada
// pessoa envolvida no mapa sobre a pendência — sem valor, só os produtos,
// data e número do mapa (pedido explícito: quem recebe não precisa ver
// quanto tá em jogo, só precisa comparecer). Uma mensagem por pessoa
// (motorista/ajudante1/ajudante2), já que o mapa pode ter mais de um
// envolvido; nomes repetidos (ex. mesma pessoa como motorista e ajudante por
// engano na planilha) não duplicam.
export function montarMensagensColaborador(linhas: Vale[]): MensagemColaborador[] {
  const principal = linhas[0]
  if (!principal) return []

  // Mesmo filtro da Observação automática do Ginfo (ver TratativaPanel.tsx)
  // — item abonado pela Ambev não é cobrado, não faz sentido cobrar
  // tratativa da pessoa por causa dele.
  const itens = linhas
    .filter(l => !linhaAbonada(l))
    .map(l => `${l.qtdeSaida - l.qtdeRetorno} ${l.item}`)
    .join(', ')

  const nomes = [...new Set(
    [principal.motorista, principal.ajudante1, principal.ajudante2].filter((n): n is string => !!n?.trim()),
  )]

  return nomes.map(nome => ({
    nome,
    mensagem: `Olá ${nome}, você possui pendências no mapa ${principal.mapa} do dia ${formatDate(principal.data)}`
      + (itens ? `, com os seguintes itens: ${itens}.` : '.')
      + ' Favor comparecer no setor financeiro no prazo de 24 horas para tratativa.',
  }))
}
