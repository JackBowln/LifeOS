import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('pede só a aba clicada: nenhum site fixo nem permissão a mais', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'),
  ) as Record<string, unknown>
  expect(manifest.permissions).toEqual(['activeTab', 'scripting'])
  for (const key of ['host_permissions', 'optional_host_permissions', 'content_scripts'])
    expect(manifest).not.toHaveProperty(key)
})
