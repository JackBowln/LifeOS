# Publicação, reversão e custos

Guia do que vai para o projeto real (`life-os-c856a`). Nada é publicado sozinho: o CI só verifica. Como ligar cada serviço externo está em [INTEGRATIONS.md](INTEGRATIONS.md), e como salvar e restaurar os dados, em [BACKUP.md](BACKUP.md).

## Antes de publicar

1. Entre com `npx firebase login`, na conta dona do projeto.
2. Rode `pnpm check` e `pnpm test:e2e`. Os dois precisam passar.
3. Faça o commit. A versão no ar precisa existir no Git, senão não há para onde voltar.
4. Se for publicar regras ou funções, ou mudar o formato de dados, [faça um backup](BACKUP.md#salvar).

## Ordem

Publique só o que mudou, sempre nesta ordem: **regras, funções, site**. O site novo pode depender das regras e das funções novas; o contrário não acontece se a mudança aceitar os dados antigos. Quando um ADR traz outra ordem, vale o ADR.

### 1. Regras e índices

```bash
npx firebase deploy --only firestore:rules,firestore:indexes,storage --project life-os-c856a
```

As regras valem para quem está com o app aberto na versão anterior. Rode `pnpm test:rules` antes.

### 2. Funções

Publique pelo nome, só as que mudaram:

```bash
npx firebase deploy --only functions:lifeos:NOME_DA_FUNCAO --project life-os-c856a
```

- Separe vários nomes por vírgula, repetindo `functions:lifeos:`.
- A compilação roda sozinha antes do envio.
- Uma função que usa um segredo ainda não criado não é publicada. Crie com `npx firebase functions:secrets:set NOME`.
- Depois de trocar um segredo, publique de novo as funções que o usam. Até lá, elas seguem com o valor antigo.

### 3. Site

```bash
VITE_MCP=true VITE_ASSISTANT=true pnpm build
```

```bash
npx firebase deploy --only hosting --project life-os-c856a
```

- O build lê `apps/web/.env`, que não vai para o Git. Nele ficam os dados públicos do projeto Firebase.
- **Recurso opcional que não estiver ligado no build some do site.** As opções são `VITE_GOOGLE_CALENDAR`, `VITE_ICLOUD_CALENDAR`, `VITE_MAPS`, `VITE_EMAIL`, `VITE_GITHUB`, `VITE_GMAIL`, `VITE_MCP` e `VITE_ASSISTANT`. As que não estão no `.env` precisam ir no comando.
- Não publique a pasta deixada pelo `pnpm test:e2e` com `CI=1`: aquele build aponta para os emuladores. Gere de novo.

## Depois de publicar

1. Abra o site numa janela anônima e entre.
2. Abra Hoje, uma nota e a Casa. Confira se não há erro no console do navegador.
3. Se publicou funções, use o recurso e veja os registros: `npx firebase functions:log --project life-os-c856a`.
4. Anote a versão e a data em [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

Quem já tem o app instalado recebe a versão nova ao abrir ou recarregar.

## Voltar atrás

Volte na ordem inversa: **site, funções, regras**.

### Site

É o caminho mais rápido, sem build: no [console do Firebase](https://console.firebase.google.com/project/life-os-c856a/hosting), em **Hosting**, abra o histórico de versões, escolha a anterior e clique em **Reverter**. Só aparecem as versões que o Hosting ainda guarda; o limite fica nas configurações de armazenamento de versões ([documentação](https://firebase.google.com/docs/hosting/manage-hosting-resources)).

### Funções e regras

Não há botão: publique de novo a partir da versão boa, numa pasta separada para não mexer no seu trabalho.

```bash
git worktree add ../lifeos-reversao VERSAO_BOA
```

```bash
cd ../lifeos-reversao && pnpm install --frozen-lockfile
```

Dali, use os comandos de publicação acima. Para gerar também o site, copie antes o `apps/web/.env`. No fim, apague a pasta com `git worktree remove ../lifeos-reversao`.

### Dados

Reverter o código não desfaz o que já foi gravado. Se a versão ruim estragou dados, siga [Restaurar](BACKUP.md#restaurar). Confira também se a versão antiga lê o que a nova gravou.

## Custos

O projeto usa o plano Blaze: há cotas grátis, e o que passa é cobrado. Valores em dólar, sem impostos, consultados em 2027-01-02.

| Serviço                                 | Grátis                                                                                               | Depois disso                                      |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Firestore                               | 1 GiB guardado; por dia, 50 mil leituras, 20 mil gravações e 20 mil exclusões                        | Preço por região, na página do Google Cloud       |
| Hosting                                 | 10 GB guardados e 360 MB transferidos por dia                                                        | US$ 0,026 por GB guardado, US$ 0,15 por GB        |
| Funções                                 | Por mês, 2 milhões de chamadas, 400 mil GB-segundos e 200 mil CPU-segundos                           | US$ 0,40 por milhão de chamadas, mais o tempo     |
| Login                                   | 50 mil pessoas ativas por mês                                                                        | Não se aplica ao uso familiar                     |
| Storage (`*.firebasestorage.app`)       | 5 GB por mês, **só em `us-central1`, `us-west1` e `us-east1`**. Em outra região, paga desde o início | Preço por região, na página do Google Cloud       |
| Segredos                                | 6 versões ativas e 10 mil acessos por mês                                                            | Cerca de US$ 0,06 por versão ao mês               |
| Agendador                               | 3 rotinas por conta de faturamento. O app usa 1 (`sendDailyDigests`)                                 | US$ 0,10 por rotina ao mês                        |
| Leitura de recibos (Cloud Vision)       | 1.000 imagens por mês. O app para em 900                                                             | US$ 1,50 por 1.000                                |
| Imagens das funções (Artifact Registry) | 0,5 GiB por mês                                                                                      | Cerca de US$ 0,10 por GiB ao mês                  |
| Assistente (Gemini)                     | Não conferido aqui                                                                                   | Veja o ADR-150 e os limites na tela do Assistente |

Fontes: [Firebase](https://firebase.google.com/pricing), [Secret Manager](https://cloud.google.com/secret-manager/pricing), [Scheduler](https://cloud.google.com/scheduler/pricing), [Vision](https://cloud.google.com/vision/pricing) e [Artifact Registry](https://cloud.google.com/artifact-registry/pricing).

Onde o custo pode aparecer primeiro:

- **Segredos:** o app declara 16 nomes, e só 6 versões são grátis. Cada troca cria uma versão; o comando `npx firebase functions:secrets:prune` lista as que nenhuma função usa e pergunta antes de destruir.
- **Storage:** depende da região do bucket, que não foi confirmada no repositório. Veja em **Storage**, no console.
- **Leituras do Firestore:** cada tela lê a coleção inteira, então crescem com o número de registros.

**O alerta de orçamento avisa, mas não interrompe o serviço** ([documentação](https://firebase.google.com/docs/projects/billing/avoid-surprise-bills)). Crie um com valor baixo em **Faturamento → Orçamentos e alertas**, no Google Cloud. Há limite que pausa o serviço para as funções, mas não para Firestore, Storage ou Hosting.

## Limitações

- Não há ambiente de testes no ar: os testes usam os emuladores, e a primeira execução real é em produção.
- Não há publicação automática nem gradual: a versão nova vale para todos de uma vez.
- Cada parte é publicada sozinha. Por alguns minutos, versões diferentes convivem.
- O backup é manual, e a restauração num projeto novo nunca foi ensaiada.
- A reversão pela pasta separada foi ensaiada só até a compilação, sem publicar.
