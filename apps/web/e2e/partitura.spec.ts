import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { exporter, importer, Settings } from '@coderline/alphatab'
import {
  acionarBotao,
  aviso,
  enviarFolha,
  novaMusica,
  responder,
  signUpAndEnter,
  uniqueEmail,
} from './fixtures'

/** Título com marcação: o desenho é SVG montado como texto, e nada do arquivo pode virar HTML. */
const MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <work><work-title>Estudo &lt;img src=x onerror="window.invadido=1"&gt;</work-title></work>
  <part-list><score-part id="P1"><part-name>Flauta</part-name></score-part></part-list>
  <part id="P1"><measure number="1">
    <attributes><divisions>1</divisions><key><fifths>0</fifths></key>
      <time><beats>4</beats><beat-type>4</beat-type></time>
      <clef><sign>G</sign><line>2</line></clef></attributes>
    ${['C', 'D', 'E', 'F'].map((nota) => `<note><pitch><step>${nota}</step><octave>5</octave></pitch><duration>1</duration><type>quarter</type></note>`).join('')}
  </measure></part>
</score-partwise>`

/** Guitar Pro com dois instrumentos, gerado aqui: nenhum arquivo de terceiros no repositório. */
function guitarPro(): Buffer {
  const settings = new Settings()
  const score = importer.ScoreLoader.loadAlphaTex(
    '\\title "Riff" \\track "Violão" 0.6.4 2.5.4 2.4.4 0.3.4 | 3.6.1 \\track "Baixo" \\tuning G2 D2 A1 E1 0.4.1 | 3.4.1',
    settings,
  )
  return Buffer.from(new exporter.Gp7Exporter().export(score, settings))
}

test('partitura e tablatura: anexa, mostra, troca de instrumento e remove (LIFE-78)', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const biblioteca: string[] = []
  page.on('request', (request) => {
    if (/alphatab|Bravura/i.test(request.url())) biblioteca.push(request.url())
  })
  await signUpAndEnter(page, uniqueEmail('partitura'))
  await page.goto('/musica')
  await novaMusica(page, 'Estudo')

  const secao = page.getByRole('region', { name: 'Partitura e tablatura' })
  const anexar = secao.getByRole('button', { name: 'Anexar partitura' })
  await expect(anexar).toBeVisible()
  expect(biblioteca, 'música sem partitura não baixa a biblioteca').toEqual([])

  await acionarBotao(anexar)
  const folha = page.getByRole('dialog', { name: 'Anexar partitura' })
  const arquivo = folha.getByLabel('Arquivo (MusicXML ou Guitar Pro)')
  const enviar = folha.getByRole('button', { name: 'Anexar', exact: true })
  const musicxml = {
    name: 'estudo.musicxml',
    mimeType: 'application/xml',
    buffer: Buffer.from(MUSICXML),
  }
  await arquivo.setInputFiles({ ...musicxml, name: 'estudo.pdf' })
  await acionarBotao(enviar)
  await expect(folha.getByRole('alert')).toHaveText('Informe de onde veio o arquivo.')
  await folha.getByLabel('Origem do arquivo').fill('Escrevi no MuseScore')
  await folha.getByLabel('Licença do arquivo').selectOption({ label: 'Feita por mim' })
  await acionarBotao(enviar)
  await expect(folha.getByRole('alert')).toContainText('Use um arquivo MusicXML')
  await arquivo.setInputFiles({ ...musicxml, buffer: Buffer.from('<quebrado') })
  await acionarBotao(enviar)
  await expect(folha.getByRole('alert')).toContainText('Não consegui ler este arquivo.')
  await arquivo.setInputFiles(musicxml)
  await enviarFolha(page, 'Anexar')

  // O desenho só entra na página quando o trecho chega à tela.
  const desenhado = async (instrumento: string) => {
    const papel = secao.getByRole('img', { name: `Partitura de Estudo: ${instrumento}` })
    await papel.scrollIntoViewIfNeeded()
    await expect(papel.locator('svg').first()).toBeVisible()
    return papel
  }
  const desenho = await desenhado('Flauta')
  await expect(desenho).toContainText('Estudo <img')
  expect(await page.evaluate(() => 'invadido' in window)).toBe(false)
  await expect(desenho.locator('img')).toHaveCount(0)
  await expect(secao).toContainText(
    'estudo.musicxml. Origem: Escrevi no MuseScore. Licença: Feita por mim.',
  )
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations, 'página com partitura').toEqual([])
  if (process.env.CAPTURA) {
    await page.waitForTimeout(500)
    await secao.screenshot({ path: `${process.env.CAPTURA}/l78-xml-${info.project.name}.png` })
  }

  await acionarBotao(secao.getByRole('button', { name: 'Remover partitura' }))
  await responder(page, 'Remover partitura')
  await expect(aviso(page)).toContainText('Partitura removida.')

  await acionarBotao(anexar)
  await arquivo.setInputFiles({
    name: 'riff.gp',
    mimeType: 'application/octet-stream',
    buffer: guitarPro(),
  })
  await folha.getByLabel('Origem do arquivo').fill('Eu escrevi')
  await enviarFolha(page, 'Anexar')
  await page.reload()
  await desenhado('Violão')
  if (process.env.CAPTURA) {
    await page.waitForTimeout(500)
    await secao.screenshot({ path: `${process.env.CAPTURA}/l78-gp-${info.project.name}.png` })
  }
  await secao.getByLabel('Instrumento').selectOption({ label: 'Baixo' })
  await desenhado('Baixo')
  // Cabe na tela sem rolagem para o lado.
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(sobra).toBe(0)
})
