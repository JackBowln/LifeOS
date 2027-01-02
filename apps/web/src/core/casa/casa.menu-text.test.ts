import { describe, expect, it } from 'vitest'
import { parseMenuText } from './casa.menu-text'

const TODAY = '2027-01-02'
const dishes = (text: string) => parseMenuText(text, TODAY).days.map((day) => day?.dish ?? null)
const weekOf = (text: string, today = TODAY) => parseMenuText(text, today).week

describe('parseMenuText (LIFE-82)', () => {
  it('lê o e-mail da rotina: dias, lista de compras e preparações', () => {
    const email = `Cardápio da semana de 04/01 a 08/01

CARDÁPIO

Segunda-feira
Jantar: Frango assado com batata

Terça-feira
Jantar: Massa à bolonhesa

LISTA DE COMPRAS

Carnes e proteínas
- Frango: 1,3 kg
- Carne picada – 1 kg

Legumes e verduras
- Batata: 2 kg
- Nenhum

VERIFICAR SE JÁ TEMOS EM CASA
- Azeite

PREPARAÇÕES QUE PODEM SER ADIANTADAS
- Segunda: temperar o frango
1. Cortar a cebola
`
    expect(parseMenuText(email, TODAY)).toEqual({
      week: '2027-01-04',
      days: [
        { dish: 'Frango assado com batata', note: '' },
        { dish: 'Massa à bolonhesa', note: '' },
        ...Array<null>(5).fill(null),
      ],
      ingredients: 'Frango: 1,3 kg\nCarne picada: 1 kg\nBatata: 2 kg',
      prep: 'Segunda: temperar o frango\nCortar a cebola',
    })
  })

  it('lê tabela em Markdown, tabela copiada do e-mail e uma linha por dia', () => {
    const expected = ['Peixe', 'Ovos', ...Array<null>(5).fill(null)]
    expect(
      dishes(
        '| Dia | Jantar | Almoço |\n| --- | --- | --- |\n| Segunda | Peixe | Peixe |\n| **Terça-feira** | Ovos | Ovos |',
      ),
    ).toEqual(expected)
    expect(dishes('Dia\tJantar\tAlmoço\nSegunda\tPeixe\tPeixe\nTerça\tOvos\tOvos')).toEqual(
      expected,
    )
    expect(dishes('**Segunda-feira** – Peixe\n- *Terça (05/01)*: Ovos')).toEqual(expected)
    expect(dishes('> Segunda-feira: Peixe\n> Terca-feira: Ovos')).toEqual(expected)
  })

  it('acha a semana, também na virada do ano, e não inventa quando o texto não diz', () => {
    expect(weekOf('Semana de 28/12 a 01/01')).toBe('2026-12-28')
    expect(weekOf('04/01 a 08/01', '2026-12-31')).toBe('2027-01-04')
    expect(weekOf('07 a 11 de dezembro de 2026')).toBe('2026-12-07')
    expect(weekOf('29 de dezembro a 2 de janeiro de 2026')).toBe('2025-12-29')
    expect(weekOf('Enviado em 1 de janeiro de 2027\nSegunda: Peixe')).toBeNull()
    expect(weekOf('31/02 a 05/03')).toBeNull()
  })

  it('prato longo continua na observação, e texto sem cardápio não traz dias', () => {
    const [day] = parseMenuText(`Segunda: ${'arroz '.repeat(30)}fim`, TODAY).days
    expect(day!.dish.length).toBeLessThanOrEqual(120)
    expect(`${day!.dish} ${day!.note}`).toBe(`${'arroz '.repeat(30)}fim`)
    expect(dishes('Oi!\nSegunda opção para o jantar')).toEqual(Array(7).fill(null))
  })
})
