# Casa 6 → módulo Casa do LifeOS: matriz de paridade

Escrito para: quem vai implementar o módulo Casa e validar a migração.

Status: **ensaiada no emulador em 2027-01-02** (LIFE-64, ADR-164), com exemplos e com o backup real de 2026-12-22. As linhas foram montadas a partir do código e das regras do projeto de origem (`house-management-app`, lidos sem alteração). A migração de produção não foi feita nem autorizada.

Projeto de origem: `house-management-app-bbb50`. A origem é somente leitura para este trabalho: nenhuma escrita, nenhuma exclusão e nenhuma sincronização bidirecional (spec §5).

Destino: `workspaces/{workspaceId}/casa/...`. A casa é um espaço compartilhado do LifeOS. As finanças pessoais do LifeOS (`users/{uid}/transactions`) não entram nessa área.

## 0. Inventário real (backup de 2026-12-22)

Lido com a conta do dono por leitura do Firestore (`listCollectionIds` e `GET`). Nenhuma escrita. O backup fica fora do repositório, em `~/Documents/lifeos-migracao/house-backup.json` (permissão 600). Contém nomes, e-mails e fotos de conta: **não commitar, não colar no chat**.

| Coleção                                                                                                             | Documentos | O que tem                                                             |
| ------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------- |
| `config/household`                                                                                                  | 1          | nome, moeda, **6 pessoas**, **2 casais**, **0 grupos personalizados** |
| `config/menuHistory`                                                                                                | 1          | 1 semana de histórico                                                 |
| `members`                                                                                                           | 1          | 1 admin (a conta do dono). As outras 5 pessoas ainda não têm conta    |
| `links`                                                                                                             | 1          | 1 vínculo pessoa → conta                                              |
| `users`                                                                                                             | 1          | perfil do dono (nome e foto)                                          |
| `menu`                                                                                                              | 1          | cardápio da semana de 2026-12-07 (com dias e tarefas de preparo)      |
| `shoppingList`                                                                                                      | 19         | todos no estado "Sugerido", todos vindos do cardápio                  |
| `bots`                                                                                                              | 1          | conta técnica das rotinas do Claude (não migrar)                      |
| `products`, `purchases`, `settlements`, `agreements`, `inventory`, `priceWatch`, `invites`, `config/mailRecipients` | 0          | sem documentos                                                        |

Consequências para a migração:

- **Não há compra, acerto, produto nem inventário reais.** A paridade de dinheiro (seção 3) não pode ser checada com dados de produção. Ela precisa de casos de teste escritos a partir das regras, com valores escolhidos, e de um conjunto de exemplos do projeto original.
- A migração real é pequena: configuração da casa (6 pessoas e 2 casais), 19 itens de lista e 1 cardápio. Isso reduz o risco, mas a origem ainda tem de ser congelada antes da importação, para não perder um item adicionado no meio.
- Cinco pessoas nunca entraram. Elas precisam de convite no LifeOS, e a vinculação com o cadastro acontece quando a conta é criada.
- A origem tem 6 pessoas e 2 casais cadastrados, mas nenhum grupo personalizado. A regra de grupos precisa ser testada com casais, não com grupos.

## 1. Mapeamento de papéis

| Origem (house-management)                          | Destino (LifeOS)                                                            | Regra de acesso                                                           | Decisão                                          |
| -------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------ |
| `members/{uid}` com `role: admin`                  | membro do espaço com papel `owner` ou `editor` e acesso à estrutura da casa | altera pessoas, grupos, acessos, convites e backups                       | Proposta: admin da casa vira `owner`. Confirmar. |
| `members/{uid}` com `role: member`                 | membro com papel `editor`                                                   | lê e escreve no dia a dia (compras, lista, acertos, inventário, cardápio) | Mantém a regra original.                         |
| Convidado (sem vínculo de morador)                 | membro com papel `viewer`                                                   | lê, sem escrever                                                          | Novo: a origem não tinha leitor.                 |
| Pessoa da casa (`config`: pessoas, casais, grupos) | entidade `person` ou `group` dentro do espaço                               | não é conta; pode existir sem conta                                       | Spec §5: não fixar seis moradores.               |
| Vínculo `links/{uid}`                              | `casaPersonLinks/{personId}` → uid do LifeOS                                | a pessoa só vincula a própria conta                                       | Feito (ADR-089): por convite; o dono se vincula. |

## 2. Matriz

Legenda de status: **a validar** (desenho pronto, sem dado real) · **planejado** (ainda sem código) · **não migrar** (com justificativa).

| #   | Origem                                             | Destino                                              | Responsável (módulo) | Regra de acesso                       | Teste de paridade                                                          | Status                                                            |
| --- | -------------------------------------------------- | ---------------------------------------------------- | -------------------- | ------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1   | `household` (nome da casa)                         | `workspaces/{id}` (nome) e `casa/config`             | Casa / Configurações | admin altera                          | nome igual no backup e na importação                                       | planejado                                                         |
| 2   | `config` (pessoas, casais, grupos personalizados)  | `casa/people`, `casa/groups`                         | Casa / Configurações | admin altera; membros leem            | mesmo número de pessoas, casais e grupos; mesmos membros por grupo         | planejado                                                         |
| 3   | `config/mailRecipients`                            | membros do espaço                                    | Casa / Cardápio      | admin altera                          | lista de e-mails igual                                                     | diferente (ADR-101); LIFE-83                                      |
| 4   | `products`                                         | `casa/products`                                      | Casa / Produtos      | membros leem e escrevem               | contagem e nomes iguais; sem duplicata ao reimportar                       | planejado                                                         |
| 5   | `shoppingList`                                     | `casa/shoppingItems` (estados iguais aos da origem)  | Casa / Lista         | membros leem e escrevem               | mesmos itens e estados; arquivados preservados                             | planejado                                                         |
| 6   | `purchases` (itens, pagadores, rateio)             | `casa/purchases`                                     | Casa / Compras       | membros leem; escrita de membros      | **total por pessoa igual ao da origem**, centavo a centavo, em cada compra | planejado                                                         |
| 7   | Despesa gerada pela compra                         | um registro de compra (uma única despesa por compra) | Casa / Despesas      | membros leem                          | a soma das despesas do período igual à da origem                           | planejado                                                         |
| 8   | `settlements` (acertos)                            | `casa/settlements` (transferência, não despesa)      | Casa / Acertos       | membros leem; só o envolvido registra | saldos por pessoa iguais depois de todos os acertos                        | planejado                                                         |
| 9   | `agreements` (acordos)                             | `casaAgreements`                                     | Casa / Acordos       | só participantes leem                 | mesmo número de acordos, com as mesmas datas                               | feito (LIFE-15, ADR-102)                                          |
| 10  | `inventory`                                        | `casa/inventory`                                     | Casa / Inventário    | membros leem e escrevem               | mesmos itens e quantidades                                                 | planejado                                                         |
| 11  | `menu/{semana}`                                    | `casaMenus/{semana}`                                 | Casa / Cardápio      | membros leem; admin e membros editam  | mesmo cardápio por semana                                                  | feito (LIFE-63)                                                   |
| 12  | `config/menuHistory`                               | `casaMenus`                                          | Casa / Cardápio      | membros leem                          | mesmo histórico                                                            | feito (LIFE-63)                                                   |
| 13  | `priceWatch/latest`                                | `casa/priceWatch`                                    | Casa / Preços        | membros leem; escrita só pela rotina  | mesmo último preço por produto                                             | a decidir (rotina)                                                |
| 14  | `invites/{email}`                                  | convites do LifeOS (`invites`)                       | Espaços              | admin cria; expira                    | convites pendentes recriados com validade nova                             | planejado                                                         |
| 15  | `bots/{uid}` (conta técnica das rotinas do Claude) | **não migrar**                                       | —                    | —                                     | —                                                                          | não migrar: conta técnica da origem, some com a migração          |
| 16  | `users/{uid}/devices` (tokens de notificação)      | **não migrar**                                       | Notificações         | —                                     | —                                                                          | não migrar: token de dispositivo; cada pessoa se registra de novo |
| 17  | Preferências e histórico de cada conta             | `users/{uid}/preferences` do LifeOS                  | Configurações        | própria conta                         | preferências de moeda e fuso preservadas                                   | planejado                                                         |

## 3. Regras de dinheiro e rateio

Estas regras são obrigatórias antes de qualquer importação (spec §5). A origem guarda centavos (`toCents`, `unitPriceCents`), mas usa números decimais para quantidade e percentual, e arredonda com `Math.round` em mais de um lugar. O LifeOS precisa de uma regra única, escrita e testada.

- Valores em centavos inteiros. Quantidade e percentual em número decimal com três casas, convertidos para centavos só no fim do cálculo.
- Moeda por lançamento. Trocar a preferência de moeda não converte nada.
- Arredondamento determinístico: a soma das partes deve ser exatamente o total. Proposta: a diferença de arredondamento vai para a primeira pessoa na ordem do cadastro. Confirmar com o exemplo do teste.
- Teste obrigatório: 10,00 € entre três pessoas. Resultado esperado com a regra proposta: 3,34 + 3,33 + 3,33.
- Casos de teste: descontos por item, devoluções (valor negativo), pagamentos parciais, saída de morador com saldo, ajustes concorrentes (mesma compra editada em duas abas).
- Percentuais validados no backend: a soma tem que ser exatamente 100%. A origem aceita diferença de até 0,01 ponto percentual; o LifeOS não aceita nenhuma.
- Acerto não é despesa: uma transferência entre duas pessoas não entra no total de gastos.
- Reenvio de uma compra com o mesmo identificador não cria segunda despesa.

## 4. Simulação antes da migração

Sem escrita na origem. Passos:

1. Obter um backup JSON pela tela de configuração do app de origem (exportar backup). Alternativa: leitura do projeto `house-management-app-bbb50` com a conta do dono, só de leitura, para gerar o mesmo arquivo.
2. Guardar o backup fora do repositório (nunca commitado). Preferir `~/` ou uma pasta fora do projeto.
3. Importar o backup em um espaço de teste do LifeOS, com emulador (nunca em produção).
4. Gerar o relatório de diferenças: por pessoa, por compra e por período, comparando totais e saldos da origem com os do LifeOS.
5. Reconciliar os saldos finais. Qualquer diferença bloqueia a migração até ser explicada.
6. Repetir a importação e confirmar que nada duplica (idempotência).
7. Ensaiar a restauração: apagar o espaço de teste e importar de novo.
8. Só então, com autorização explícita, planejar a migração real. A decisão de hoje não autoriza a migração de produção nem a exclusão da origem.

### Como rodar o ensaio

Com os emuladores ligados (`pnpm emulators`):

```bash
node tools/migrar-casa.mjs importar ~/Documents/lifeos-migracao/house-backup.json --relatorio ~/Documents/lifeos-migracao/relatorio.json
```

- A ferramenta **só escreve no emulador**: não existe opção de projeto real.
- O terminal mostra contagens. Nomes e valores ficam no relatório, que é recusado dentro do repositório.
- O relatório compara contagens, gasto por pessoa e mês, e saldo por pessoa. Qualquer diferença ou registro que não converte deixa a migração **bloqueada**.
- Repetir não duplica. O que alguém mudou no destino depois da importação não é sobrescrito.
- `desfazer`, no lugar de `importar`, apaga só o que veio da importação e continua igual.
- Para ver no app, importe num espaço de uma conta criada no emulador: `--espaco ID --conta UID`.

### O que muda na conversão

- **Arredondamento:** as duas contas dão o centavo que sobra a pessoas diferentes em algumas divisões por peso. Nesses casos, a compra entra com os valores exatos da origem.
- **Andar e casa inteira:** viram a lista de pessoas que a origem considera hoje. O andar não vira grupo.
- **Estados da lista:** Comprado fica comprado; Cancelado e Indisponível saem da lista; os demais ficam a comprar.
- **Estoque:** "2 kg" vira quantidade e unidade. Texto livre entra como 0, com aviso.
- **Acordos:** só quem importa consegue ler, até incluir os participantes com conta.
- **Não entram:** categoria, preço e validade de produtos (a LIFE-80 criou os campos, mas a origem não tinha nenhum documento em `products` nem em `inventory`), preços acompanhados, e-mails do cardápio, convites, observação e forma de pagamento dos acertos.

### Plano de reversão

Vale para a migração real, quando for autorizada.

1. **Antes:** backup do LifeOS ([BACKUP.md](BACKUP.md)) e novo backup da Casa 6, com a casa avisada para não usar os dois ao mesmo tempo. O ensaio é repetido com esse backup novo.
2. **A origem continua intacta.** Nada é apagado nem escrito nela. Enquanto ela existir, voltar é reabrir o app antigo.
3. **Voltar logo depois:** `desfazer` apaga o que foi importado. O que já mudou no LifeOS fica, e é listado para decidir caso a caso.
4. **Voltar depois de dias de uso:** registros novos do LifeOS não voltam para a Casa 6. Eles teriam de ser lançados lá à mão. Por isso, o prazo combinado para desistir deve ser curto.
5. **Se o banco ficar inconsistente:** restaurar o backup do passo 1 num projeto novo.

A ferramenta atual recusa o projeto real de propósito. Liberar isso é outra tarefa, com autorização do dono.

## 5. Serviços e custos

Decisões do dono (2026-12-22) e o que elas implicam:

| Serviço                                  | Uso                                                                   | Custo                                                                                                                                                                           | Ação                                                                                                                                                                                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resend                                   | reenvio do cardápio por e-mail (substitui o envio por SMTP da origem) | camada gratuita: 3.000 e-mails por mês e 100 por dia, segundo a pesquisa de 2026-12-22. Confirmar em resend.com/pricing                                                         | Dono cria a conta e informa o domínio. A chave vai para o Secret Manager do projeto do LifeOS, com este nome: `RESEND_API_KEY`. Finalidade: enviar o cardápio. Alternativa sem a chave: o botão de reenvio fica desativado com aviso. |
| Gemini (IA para talão e foto)            | leitura de talão e de foto de item                                    | **a decidir**. A camada gratuita da API usa o conteúdo enviado para melhorar produtos do Google, e revisores humanos podem ler. A camada paga não usa para isso, mas tem custo. | Dono escolhe: (a) camada paga com cobrança ativada, (b) outro provedor configurável, ou (c) sem IA: edição manual. Sem chave, o fluxo manual continua.                                                                                |
| Firebase (Firestore, Functions, Storage) | dados e funções                                                       | as funções do projeto `life-os-c856a` já estão implantadas, o que exige plano Blaze (confirmar). Uso da casa deve ficar na cota gratuita, mas a cobrança existe                 | Sem novo serviço pago sem autorização.                                                                                                                                                                                                |
| Ditado por voz                           | inventário                                                            | Web Speech API do navegador, sem custo                                                                                                                                          | Sem ação. Sem suporte em todos os navegadores: fallback de gravação, a decidir.                                                                                                                                                       |

Regra de segurança: nenhum valor de chave é pedido nem colado no chat. Para cada chave, o dono cria o segredo com o comando `firebase functions:secrets:set NOME`, no próprio terminal.

## 6. O que fica fora da migração

- Dados pessoais de cada morador que não são da casa (pertencem à conta).
- Credenciais e tokens da origem.
- Regras permissivas da origem: o LifeOS usa as próprias regras, com isolamento por espaço e testes de regras.
- Texto de permissões desatualizado da tela de configuração da origem: não é copiado.
