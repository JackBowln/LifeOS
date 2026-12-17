import { describe, expect, it } from 'vitest'
import { linkableProviders } from './provider-links'

describe('vinculação de provedores', () => {
  it('conta só com e-mail pode ligar Google e não precisa de senha', () => {
    expect(linkableProviders(['password'])).toEqual({ google: true, password: false })
  })

  it('conta só com Google pode definir senha e não precisa ligar Google', () => {
    expect(linkableProviders(['google.com'])).toEqual({ google: false, password: true })
  })

  it('conta sem provedores conhecidos oferece as duas formas', () => {
    expect(linkableProviders([])).toEqual({ google: true, password: true })
  })
})
