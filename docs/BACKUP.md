# Backup e restauração

O script `tools/backup.mjs` salva o LifeOS numa pasta do seu computador e restaura essa pasta num destino vazio. Não usa serviço pago nem agenda nada: roda quando você manda. Decisão na ADR-098.

## O que entra e o que não entra

| Parte                                | No backup | Depois de restaurar                                |
| ------------------------------------ | --------- | -------------------------------------------------- |
| Documentos do Firestore              | Sim       | Iguais, com os mesmos ids                          |
| Arquivos do Storage                  | Sim       | Iguais, no mesmo caminho                           |
| Contas (id, e-mail, nome, provedor)  | Sim       | Mesmo id. Quem entra pelo Google continua entrando |
| Senhas                               | Não       | Use "Esqueci minha senha"                          |
| Tokens de integração                 | Não       | Conecte de novo Spotify, ListenBrainz e as outras  |
| Segredos das funções                 | Não       | Crie de novo com `firebase functions:secrets:set`  |
| Regras, funções e site               | Não       | Publique a partir deste repositório                |
| Rascunhos que só existem no aparelho | Não       | Continuam no aparelho, se ele não foi limpo        |

A pasta contém dados pessoais em texto aberto. Ela é criada só para o seu usuário, e o script recusa gravar dentro do repositório. Guarde uma cópia num disco criptografado, fora deste computador.

## Salvar

Emuladores ligados (`pnpm emulators`):

```bash
node tools/backup.mjs salvar
```

Projeto real. A credencial é a que o Firebase CLI guarda depois de `firebase login`:

```bash
GOOGLE_APPLICATION_CREDENTIALS="$(ls ~/.config/firebase/*_application_default_credentials.json)" node tools/backup.mjs salvar --projeto ID_DO_PROJETO --bucket NOME_DO_BUCKET
```

- O destino padrão é `~/Documents/lifeos-backups`. Mude com `--destino PASTA`.
- Este comando só lê o projeto. Cada documento conta como leitura na cota do Firestore.
- Evite usar o app durante o backup: ele lê uma coleção por vez, e uma mudança no meio pode entrar pela metade.
- Faça um antes de publicar regras ou funções, antes de migrar dados e uma vez por mês.

Para conferir uma pasta antiga, sem escrever nada:

```bash
node tools/backup.mjs conferir PASTA
```

## Restaurar

O script só escreve em destino **vazio** e, no fim, relê tudo e compara com o backup. Se algo falhar no meio, o destino fica incompleto: esvazie e comece de novo.

### Ver ou recuperar parte dos dados

Restaure nos emuladores. Nada em produção muda.

1. Ligue os emuladores: `pnpm --filter @lifeos/functions build` e `pnpm emulators`.
2. Restaure: `node tools/backup.mjs restaurar PASTA`.
3. Abra o app ligado neles: `VITE_USE_FIREBASE_EMULATORS=true pnpm dev`.
4. Em "Esqueci minha senha", peça o link. Ele aparece no terminal dos emuladores.
5. Copie para o app real o que faltava.

### Perda total

O caminho é um projeto Firebase novo, nunca por cima do atual.

1. Crie o projeto, com Firestore, Storage e Authentication nas mesmas regiões.
2. Restaure: o comando de salvar, trocando `salvar` por `restaurar PASTA`, com `--projeto`, `--bucket` e `--confirmo` do projeto novo.
3. Crie os segredos e publique, nesta ordem: regras, funções e site. Atualize `apps/web/.env` antes do build.
4. Entre, confira uma nota com imagem e os saldos da Casa, e conecte as integrações.

## Ensaio

`pnpm test:backup` faz o ciclo completo nos emuladores, pelo app: cria conta, compra e nota com imagem, salva, apaga tudo, restaura, entra e confere. Também verifica as recusas: destino ocupado, projeto real sem confirmação, pasta dentro do repositório e backup alterado. O CI roda esse ensaio a cada envio.

O backup do projeto real foi feito em 2026-12-22. **Ainda não feito:** restauração num projeto Firebase novo.
