---
id: LIFE-94
title: Tocar uma faixa recente com letra e acordes, sem salvar
status: To Do
assignee: []
created_date: '2026-12-24T11:50:41Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tocar uma música recém-ouvida exige sair do app para procurar a cifra ou salvar a música antes. Uma faixa recente do Spotify passa a abrir uma página com a letra automática, os acordes por parte vindos de uma base privada e um atalho para buscar e colar a cifra. A base tem licença não comercial: só contas autorizadas a consultam, e ela fica fora do repositório. Baixar os dados e publicar a função dependem de autorização. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Uma faixa de Recentes ou a que está tocando abre uma página de tocar, e nada é salvo em Minhas músicas
- [ ] #2 A letra aparece sozinha quando há uma versão exata; havendo dúvida, a pessoa escolhe, e o texto da letra não é gravado
- [ ] #3 Se a faixa existir na base, os acordes aparecem por parte, com troca de tom, crédito e aviso de que não estão alinhados à letra
- [ ] #4 Só contas autorizadas recebem acordes da base, e ela não é acessível diretamente pelo navegador
- [ ] #5 Sem acordes na base, a tela diz isso, oferece a busca no Cifra Club e nunca mostra acordes inventados
- [ ] #6 Colar a cifra, com a origem, salva a música com aviso, e abrir a faixa de novo mostra essa cifra
- [ ] #7 Falha ou falta de internet em uma fonte não esconde a outra, e dá para tentar de novo
- [ ] #8 Recarregar mantém a página; uma faixa que saiu dos recentes explica o motivo e leva de volta a Música
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
