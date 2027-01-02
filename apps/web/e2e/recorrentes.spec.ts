import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import {
  abrirFormulario,
  acaoDe,
  acionarBotao,
  aviso,
  enviarFolha,
  signUpAndEnter,
  todayLisbon,
  uniqueEmail,
} from './fixtures'

const br = (data: string) => data.split('-').reverse().join('/')

test('despesa recorrente: avisa, lança só com confirmação, pausa e encerra (LIFE-70)', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signUpAndEnter(page, uniqueEmail('recorrente'))
  await page.goto('/financas')
  const axe = async (tela: string) => {
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations, tela).toEqual([])
  }
  const hoje = todayLisbon()
  // Dia 5 do mês que vem: existe em todos os meses.
  const [ano, mes] = hoje.split('-').map(Number) as [number, number]
  const dia5 = (meses: number) =>
    new Date(Date.UTC(ano, mes - 1 + meses, 5)).toISOString().slice(0, 10)

  const recorrentes = page.getByRole('region', { name: 'Despesas recorrentes' })
  const linha = recorrentes.getByRole('listitem').filter({ hasText: 'Internet' })
  const lancados = page
    .getByRole('region', { name: 'Lançamentos do mês' })
    .getByRole('listitem')
    .filter({ hasText: 'Internet' })

  const folha = await abrirFormulario(page, 'Nova recorrente', 'Nova despesa recorrente')
  await folha.getByLabel(/^Valor/).fill('39,90')
  await folha.getByLabel('Descrição').fill('Internet')
  await folha.getByLabel('Categoria').fill('Casa')
  await acionarBotao(folha.getByRole('button', { name: 'Salvar recorrente' }))
  await expect(folha.getByRole('alert')).toHaveText('Informe o próximo vencimento.')
  await folha.getByLabel('Próximo vencimento').fill(hoje)
  await axe('folha de recorrente')
  await enviarFolha(page, 'Salvar recorrente')
  await expect(linha).toContainText(`Vence em ${br(hoje)} · Mensal · Casa`)
  // Cadastrar não lança nada.
  await expect(lancados).toHaveCount(0)

  // Aviso na central, sem o valor, e dá para desligar.
  await page.goto('/automacoes')
  const central = page.getByRole('region', { name: 'Central de avisos' })
  const alerta = central.getByRole('listitem').filter({ hasText: 'Internet' })
  await expect(alerta).toContainText('Vence hoje')
  await expect(central).not.toContainText('39,90')
  const regra = page.getByRole('checkbox', { name: /Despesas recorrentes perto do vencimento/ })
  await regra.click()
  await expect(alerta).toHaveCount(0)
  await regra.click()
  await alerta.getByRole('link', { name: 'Abrir' }).click()

  // Editar o vencimento e lançar com o valor que veio na conta.
  await acaoDe(page, 'Internet, recorrente', 'Editar')
  await page.getByLabel('Próximo vencimento').fill(dia5(1))
  await enviarFolha(page, 'Salvar recorrente')
  await acionarBotao(recorrentes.getByRole('button', { name: 'Registrar: Internet' }))
  const registro = page.getByRole('dialog', { name: 'Registrar Internet' })
  await expect(registro).toContainText('Nenhum pagamento é feito.')
  await expect(registro.getByLabel('Data')).toHaveValue(dia5(1))
  await axe('folha de registrar')
  await registro.getByLabel(/^Valor/).fill('42,10')
  await enviarFolha(page, 'Registrar lançamento')
  await expect(aviso(page)).toContainText(`Próximo vencimento: ${br(dia5(2))}.`)
  await expect(lancados).toHaveCount(1)
  await expect(lancados).toContainText('42,10')
  await expect(linha).toContainText(`Vence em ${br(dia5(2))}`)

  // Voltar o vencimento ao mês já lançado não duplica.
  await acaoDe(page, 'Internet, recorrente', 'Editar')
  await page.getByLabel('Próximo vencimento').fill(dia5(1))
  await enviarFolha(page, 'Salvar recorrente')
  await acionarBotao(recorrentes.getByRole('button', { name: 'Registrar: Internet' }))
  await acionarBotao(registro.getByRole('button', { name: 'Registrar lançamento' }))
  await expect(registro.getByRole('alert')).toContainText('Este vencimento já foi lançado.')
  await acionarBotao(registro.getByRole('button', { name: 'Cancelar' }))
  await acaoDe(page, 'Internet, recorrente', 'Pular este vencimento')
  await expect(linha).toContainText(`Vence em ${br(dia5(2))}`)
  await expect(lancados).toHaveCount(1)

  await acaoDe(page, 'Internet, recorrente', 'Pausar')
  await expect(linha).toContainText('Pausada')
  await expect(linha.getByRole('button', { name: 'Registrar: Internet' })).toHaveCount(0)
  await acaoDe(page, 'Internet, recorrente', 'Retomar')
  await expect(linha).toContainText(`Vence em ${br(dia5(2))}`)
  await acaoDe(page, 'Internet, recorrente', 'Encerrar')
  await expect(linha).toContainText('Encerrada')
  await page.reload()
  await expect(linha).toContainText('Encerrada')
  await axe('/financas com recorrentes')
  if (process.env.CAPTURA)
    await recorrentes.screenshot({
      path: `${process.env.CAPTURA}/l70-${test.info().project.name}.png`,
    })
})
