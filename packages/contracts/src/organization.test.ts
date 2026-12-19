import { describe, expect, it } from 'vitest'
import {
  ATTACHMENT_QUOTA_BYTES,
  attachmentPath,
  AttachmentSchema,
  attachmentThumbPath,
  checkItemValues,
  CollectionDraftSchema,
  DocumentDraftSchema,
  fitsQuota,
  ItemSchema,
  itemSearchKey,
  JournalDraftSchema,
  NoteDraftSchema,
  safeFileName,
  type CollectionField,
} from './organization'

const FIELDS: CollectionField[] = [
  { key: 'artista', label: 'Artista', type: 'text', options: [] },
  { key: 'ano', label: 'Ano', type: 'number', options: [] },
  { key: 'comprado', label: 'Comprado em', type: 'date', options: [] },
  { key: 'emprestado', label: 'Emprestado', type: 'boolean', options: [] },
  { key: 'estado', label: 'Estado', type: 'enum', options: ['novo', 'usado'] },
  { key: 'loja', label: 'Loja', type: 'url', options: [] },
  { key: 'codigo', label: 'Código', type: 'barcode', options: [] },
]

describe('notas', () => {
  it('normaliza etiquetas: minúsculas, sem repetição, na ordem da primeira ocorrência', () => {
    const draft = NoteDraftSchema.parse({ title: ' Ideias ', tags: ['Casa', 'casa', 'Viagem'] })
    expect(draft.title).toBe('Ideias')
    expect(draft.tags).toEqual(['casa', 'viagem'])
    expect(draft.body).toBe('')
  })

  it('recusa etiqueta com espaço e mais de 10 etiquetas', () => {
    expect(NoteDraftSchema.safeParse({ title: 'x', tags: ['duas palavras'] }).success).toBe(false)
    const tags = Array.from({ length: 11 }, (_, i) => `t${i}`)
    expect(NoteDraftSchema.safeParse({ title: 'x', tags }).success).toBe(false)
  })

  it('recusa corpo acima de 20 mil caracteres e título vazio', () => {
    expect(NoteDraftSchema.safeParse({ title: 'x', body: 'a'.repeat(20_001) }).success).toBe(false)
    expect(NoteDraftSchema.safeParse({ title: '   ' }).success).toBe(false)
  })
})

describe('diário', () => {
  it('exige data civil válida e texto não vazio', () => {
    expect(JournalDraftSchema.safeParse({ date: '2026-02-30', body: 'oi' }).success).toBe(false)
    expect(JournalDraftSchema.safeParse({ date: '2026-12-17', body: '   ' }).success).toBe(false)
    expect(JournalDraftSchema.safeParse({ date: '2026-12-17', body: 'oi' }).success).toBe(true)
  })
})

describe('documentos', () => {
  it('recusa vencimento anterior à emissão', () => {
    const result = DocumentDraftSchema.safeParse({
      title: 'Seguro',
      category: 'contrato',
      issueDate: '2026-05-01',
      expiryDate: '2026-04-01',
    })
    expect(result.success).toBe(false)
  })

  it('recusa lembrete sem vencimento e aceita vencimento sem lembrete', () => {
    expect(
      DocumentDraftSchema.safeParse({ title: 'CNH', category: 'conducao', reminderDays: 30 })
        .success,
    ).toBe(false)
    const ok = DocumentDraftSchema.parse({
      title: 'CNH',
      category: 'conducao',
      expiryDate: '2030-01-01',
    })
    expect(ok.reminderDays).toBeNull()
    expect(ok.holder).toBe('')
  })

  it('recusa categoria fora da lista', () => {
    expect(DocumentDraftSchema.safeParse({ title: 'x', category: 'outra' }).success).toBe(false)
  })
})

describe('coleções', () => {
  it('exige opções em campo de lista e chaves únicas', () => {
    expect(
      CollectionDraftSchema.safeParse({
        name: 'LPs',
        fields: [{ key: 'estilo', label: 'Estilo', type: 'enum' }],
      }).success,
    ).toBe(false)
    expect(
      CollectionDraftSchema.safeParse({
        name: 'LPs',
        fields: [
          { key: 'ano', label: 'Ano', type: 'number' },
          { key: 'ano', label: 'Ano 2', type: 'number' },
        ],
      }).success,
    ).toBe(false)
  })

  it('exige chave em minúsculas, começando por letra', () => {
    expect(
      CollectionDraftSchema.safeParse({
        name: 'LPs',
        fields: [{ key: 'Ano', label: 'Ano', type: 'number' }],
      }).success,
    ).toBe(false)
  })

  it('limita a 20 campos', () => {
    const fields = Array.from({ length: 21 }, (_, i) => ({
      key: `campo${i}`,
      label: `Campo ${i}`,
      type: 'text',
    }))
    expect(CollectionDraftSchema.safeParse({ name: 'Grande', fields }).success).toBe(false)
  })
})

describe('valores de item conferidos pelo schema', () => {
  it('vazio vira null e chave que não é campo é ignorada', () => {
    const { values, errors } = checkItemValues(FIELDS, {
      artista: '  ',
      ano: '',
      extra: 'sobra',
    })
    expect(errors).toEqual({})
    expect(values.artista).toBeNull()
    expect(values.ano).toBeNull()
    expect('extra' in values).toBe(false)
  })

  it('número aceita vírgula decimal e recusa texto', () => {
    expect(checkItemValues(FIELDS, { ano: '1999' }).values.ano).toBe(1999)
    expect(checkItemValues(FIELDS, { ano: '12,5' }).values.ano).toBe(12.5)
    expect(checkItemValues(FIELDS, { ano: 'abc' }).errors.ano).toBeDefined()
  })

  it('data precisa ser civil e válida', () => {
    expect(checkItemValues(FIELDS, { comprado: '2026-12-17' }).values.comprado).toBe('2026-12-17')
    expect(checkItemValues(FIELDS, { comprado: '17/12/2026' }).errors.comprado).toBeDefined()
  })

  it('booleano aceita sim/não em texto', () => {
    expect(checkItemValues(FIELDS, { emprestado: 'Sim' }).values.emprestado).toBe(true)
    expect(checkItemValues(FIELDS, { emprestado: 'não' }).values.emprestado).toBe(false)
    expect(checkItemValues(FIELDS, { emprestado: 'talvez' }).errors.emprestado).toBeDefined()
  })

  it('lista aceita só as opções do campo', () => {
    expect(checkItemValues(FIELDS, { estado: 'usado' }).values.estado).toBe('usado')
    expect(checkItemValues(FIELDS, { estado: 'quebrado' }).errors.estado).toBeDefined()
  })

  it('link aceita só http e https', () => {
    expect(checkItemValues(FIELDS, { loja: 'https://exemplo.com/x' }).errors.loja).toBeUndefined()
    expect(checkItemValues(FIELDS, { loja: 'javascript:alert(1)' }).errors.loja).toBeDefined()
  })
})

describe('código de barras no item', () => {
  it('grava só dígitos válidos, sem espaços', () => {
    const { values, errors } = checkItemValues(FIELDS, { codigo: '978-0-306-40615-7' })
    expect(errors).toEqual({})
    expect(values.codigo).toBe('9780306406157')
  })

  it('recusa código com dígito verificador errado', () => {
    expect(checkItemValues(FIELDS, { codigo: '9780306406158' }).errors.codigo).toBeDefined()
  })
})

describe('chave de busca do item', () => {
  it('ignora acentos e maiúsculas, e inclui valores', () => {
    expect(itemSearchKey('Álbum Ótimo', { artista: 'Caetano', ano: 1979 })).toBe(
      'album otimo caetano 1979',
    )
  })
})

describe('anexos de imagem e arquivo (ADR-063)', () => {
  const ATTACHMENT = {
    id: 'att_1',
    name: 'nota fiscal.pdf',
    contentType: 'application/pdf',
    size: 2048,
    path: 'workspaces/ws1/attachments/att_1/nota fiscal.pdf',
    uploadedAt: '2026-12-18T10:00:00.000Z',
  }
  const IMAGE_FIELD: CollectionField = { key: 'foto', label: 'Foto', type: 'image', options: [] }
  const FILE_FIELD: CollectionField = { key: 'doc', label: 'Doc', type: 'file', options: [] }

  it('aceita anexos do tipo certo e guarda só os metadados', () => {
    const image = { ...ATTACHMENT, name: 'capa.png', contentType: 'image/png', id: 'att_2' }
    const check = checkItemValues([IMAGE_FIELD], {
      foto: [{ ...image, path: 'workspaces/ws1/attachments/att_2/capa.png' }],
    })
    expect(check.errors).toEqual({})
    expect(check.values.foto).toHaveLength(1)
  })

  it('recusa formato que o campo não aceita e anexo com caminho de outra pasta', () => {
    expect(checkItemValues([IMAGE_FIELD], { foto: [ATTACHMENT] }).errors.foto).toMatch(
      /Formato não aceito/,
    )
    const forged = { ...ATTACHMENT, path: 'workspaces/ws1/attachments/outro/nota.pdf' }
    expect(checkItemValues([FILE_FIELD], { doc: [forged] }).errors.doc).toMatch(/Anexo inválido/)
  })

  it('lista vazia vira valor vazio; limite de dez anexos por campo', () => {
    expect(checkItemValues([FILE_FIELD], { doc: [] }).values.doc).toBeNull()
    const many = Array.from({ length: 11 }, (_, index) => ({
      ...ATTACHMENT,
      id: `a${index}`,
      path: `workspaces/ws1/attachments/a${index}/nota fiscal.pdf`,
    }))
    expect(checkItemValues([FILE_FIELD], { doc: many }).errors.doc).toBeDefined()
  })

  it('nome de arquivo seguro: sem barras, sem controle e sem nomes especiais', () => {
    expect(safeFileName('../../etc/passwd')).not.toContain('/')
    expect(safeFileName('a\u0000b.png')).toBe('a_b.png')
    expect(safeFileName('..')).toBe('arquivo')
    expect(safeFileName('x'.repeat(300) + '.pdf').endsWith('.pdf')).toBe(true)
    expect(attachmentPath('ws1', 'att_9', 'foto.jpg')).toBe(
      'workspaces/ws1/attachments/att_9/foto.jpg',
    )
  })

  it('cota de anexos: cabe até 1 GiB por espaço', () => {
    expect(fitsQuota(0, 10)).toBe(true)
    expect(fitsQuota(ATTACHMENT_QUOTA_BYTES - 10, 10)).toBe(true)
    expect(fitsQuota(ATTACHMENT_QUOTA_BYTES - 9, 10)).toBe(false)
  })

  it('miniatura de anexo: mesma pasta do anexo, nunca fora do espaço', () => {
    expect(attachmentThumbPath('ws1', 'att_1')).toBe(
      'workspaces/ws1/attachments/att_1/miniatura-att_1.jpg',
    )
    expect(
      AttachmentSchema.safeParse({ ...ATTACHMENT, thumbPath: attachmentThumbPath('ws1', 'att_1') })
        .success,
    ).toBe(true)
    expect(
      AttachmentSchema.safeParse({ ...ATTACHMENT, thumbPath: 'workspaces/ws1/outra/x.jpg' })
        .success,
    ).toBe(false)
  })

  it('a busca encontra o nome do arquivo anexado', () => {
    const key = itemSearchKey('Garantia', { doc: [{ ...ATTACHMENT, name: 'Recibo Mercado.pdf' }] })
    expect(key).toContain('recibo')
  })
})

describe('itens avulsos e fotos (ADR-066)', () => {
  const BASE = {
    id: 'i1',
    workspaceId: 'ws1',
    state: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
    createdAt: '2026-12-18T10:00:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    title: 'Caneca azul',
    values: {},
    searchKey: 'caneca azul',
    deletedAt: null,
  }

  it('aceita item sem coleção e põe fotos vazias quando faltam', () => {
    const parsed = ItemSchema.parse({ ...BASE, collectionId: null })
    expect(parsed.collectionId).toBeNull()
    expect(parsed.photos).toEqual([])
  })

  it('recusa mais de dez fotos no item', () => {
    const photo = {
      id: 'a1',
      name: 'foto.png',
      contentType: 'image/png',
      size: 10,
      path: 'workspaces/ws1/attachments/a1/foto.png',
      uploadedAt: '2026-12-18T10:00:00.000Z',
    }
    const photos = Array.from({ length: 11 }, () => photo)
    expect(ItemSchema.safeParse({ ...BASE, collectionId: null, photos }).success).toBe(false)
  })
})
