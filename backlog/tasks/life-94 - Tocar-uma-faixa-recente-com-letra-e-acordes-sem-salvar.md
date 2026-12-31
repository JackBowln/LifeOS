---
id: LIFE-94
title: Tocar uma faixa recente com letra e acordes, sem salvar
status: Done
assignee:
  - '@claude'
created_date: '2026-12-24T11:50:41Z'
updated_date: '2026-12-31T19:23:09Z'
field_updated_at:
  status: '2026-12-31T19:23:09.461Z'
  assignee: '2026-12-31T17:44:14.982Z'
  content: '2026-12-31T19:23:09.388Z'
labels:
  - pedido
  - musica
milestone: m-1
dependencies:
  - LIFE-61
priority: medium
type: feature
ordinal: 94000
workflow_history:
  - at: '2026-12-24T11:50:41Z'
    status: To Do
  - at: '2026-12-31T17:44:14Z'
    from: To Do
    status: In Progress
  - at: '2026-12-31T17:57:58Z'
    checked: {ac: [1, 2, 6, 8]}
  - at: '2026-12-31T19:20:05Z'
    checked: {ac: [3, 4, 5, 7], dod: [1, 2, 3]}
  - at: '2026-12-31T19:23:09Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tocar uma música recém-ouvida exige sair do app para procurar a cifra ou salvar a música antes. Uma faixa recente do Spotify passa a abrir uma página com a letra automática, os acordes por parte vindos de uma base privada e um atalho para buscar e colar a cifra. A base tem licença não comercial: só contas autorizadas a consultam, e ela fica fora do repositório. Baixar os dados e publicar a função dependem de autorização. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Uma faixa de Recentes ou a que está tocando abre uma página de tocar, e nada é salvo em Minhas músicas
- [x] #2 A letra aparece sozinha quando há uma versão exata; havendo dúvida, a pessoa escolhe, e o texto da letra não é gravado
- [x] #3 Se a faixa existir na base, os acordes aparecem por parte, com troca de tom, crédito e aviso de que não estão alinhados à letra
- [x] #4 Só contas autorizadas recebem acordes da base, e ela não é acessível diretamente pelo navegador
- [x] #5 Sem acordes na base, a tela diz isso, oferece a busca no Cifra Club e nunca mostra acordes inventados
- [x] #6 Colar a cifra, com a origem, salva a música com aviso, e abrir a faixa de novo mostra essa cifra
- [x] #7 Falha ou falta de internet em uma fonte não esconde a outra, e dá para tentar de novo
- [x] #8 Recarregar mantém a página; uma faixa que saiu dos recentes explica o motivo e leva de volta a Música
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-31: primeira parte pronta (página de tocar, letra automática, atalho e cifra colada; ADR-155). E2E completo: 554 passaram, 4 pulados. Critérios 3, 4, 5 e 7 dependem da base de acordes. Base baixada com autorização do dono, fora do repositório: 430.323 faixas com código do Spotify, 2.229 de gêneros brasileiros, 37% dos registros sem partes e até 136 partes por faixa. Falta medir a cobertura com as faixas ouvidas pelo dono antes de construir o índice.

Cobertura medida em 2026-12-31 com 100 faixas indicadas pelo dono: 28 na base, acima do mínimo de 4 em 20. Das 28, 13 têm três ou mais partes, 4 têm uma ou duas e 11 são só a sequência de acordes. O índice precisa aceitar faixa sem partes e mais de 60 partes.

2026-12-31: segunda parte pronta (ADR-156): índice, função songChords restrita a contas e acordes por parte na tela. Regras 233, E2E completo 556 passaram e 4 pulados. Função conferida no emulador com um arquivo real do índice. Não testado com a conta real do Spotify (LIFE-61).

Publicado em 2026-12-31 na versão 6e7ad55: índice, função songChords e site, nesta ordem. Falta o dono conferir com a própria conta.
<!-- SECTION:NOTES:END -->
