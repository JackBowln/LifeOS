<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import {
  CASA_AGREEMENT_MAX_VERSIONS,
  CASA_MAX_PARTICIPANTS,
  type CasaAgreement,
} from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import { todayIn } from '@/core/work/work.logic'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

const props = defineProps<{ uid: string; timeZone: string; canEdit: boolean }>()

const casa = useCasaStore()
const busy = ref(false)
const message = ref('')
const problem = ref('')
const editing = ref<CasaAgreement | null>(null)

/** Contas com nome na Casa. Quem não tem conta vinculada não conseguiria ver o acordo. */
const nameByUid = computed(
  () =>
    new Map(
      (casa.links ?? []).map((link) => [
        link.uid,
        casa.peopleById.get(link.personId)?.name ?? 'Pessoa sem nome',
      ]),
    ),
)
const nameOf = (uid: string): string =>
  uid === props.uid ? 'Você' : (nameByUid.value.get(uid) ?? 'Conta sem vínculo')
/** As outras contas que podem participar, mais quem já participa. */
const others = computed(() =>
  [...new Set([...nameByUid.value.keys(), ...(editing.value?.participantUids ?? [])])]
    .filter((uid) => uid !== props.uid)
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'pt-BR')),
)

const form = reactive({ text: '', date: todayIn(props.timeZone), others: [...others.value] })
// Os vínculos podem chegar depois da tela: num acordo ainda em branco, todos começam marcados.
watch(others, (uids) => {
  if (!editing.value && !form.text) form.others = [...uids]
})

const byDate = computed(() =>
  [...(casa.agreements ?? [])].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  ),
)
const groups = computed(() =>
  [
    { title: 'Em vigor', active: true },
    { title: 'Arquivados', active: false },
  ]
    .map((group) => ({
      ...group,
      items: byDate.value.filter((agreement) => agreement.active === group.active),
    }))
    .filter((group) => group.items.length > 0),
)

const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' })
const dateText = (date: string): string => dateFormat.format(new Date(`${date}T00:00:00Z`))
const shortText = (text: string): string => (text.length > 40 ? `${text.slice(0, 40)}…` : text)
const focusText = () => nextTick(() => document.getElementById('casa-acordo-texto')?.focus())

function reset(): void {
  editing.value = null
  problem.value = ''
  form.text = ''
  form.date = todayIn(props.timeZone)
  form.others = [...others.value]
}

async function edit(agreement: CasaAgreement): Promise<void> {
  editing.value = agreement
  problem.value = ''
  message.value = ''
  form.text = agreement.text
  form.date = agreement.date
  form.others = agreement.participantUids.filter((uid) => uid !== props.uid)
  await focusText()
}

async function save(): Promise<void> {
  if (busy.value) return
  problem.value = ''
  message.value = ''
  const text = form.text.trim()
  const current = editing.value
  const live = casa.agreements?.find((agreement) => agreement.id === current?.id)
  if (!text) problem.value = 'Escreva o acordo.'
  else if (!form.date) problem.value = 'Informe a data do acordo.'
  else if (form.others.length >= CASA_MAX_PARTICIPANTS)
    problem.value = `Escolha até ${CASA_MAX_PARTICIPANTS} participantes, contando você.`
  else if (current && !live) problem.value = 'Você não participa mais deste acordo.'
  else if (current && live && live.version !== current.version) {
    editing.value = live
    problem.value = `Este acordo mudou enquanto você editava. Agora está: "${live.text}" (${dateText(live.date)}). Confira e salve de novo.`
  } else if (
    current &&
    current.history.length >= CASA_AGREEMENT_MAX_VERSIONS &&
    (text !== current.text || form.date !== current.date)
  )
    problem.value = 'Este acordo já mudou vezes demais. Arquive-o e crie outro.'
  if (problem.value) return

  busy.value = true
  let saved = false
  try {
    await casa.saveAgreement(
      current,
      {
        text,
        date: form.date,
        participantUids: [props.uid, ...form.others],
        active: current?.active ?? true,
      },
      props.uid,
    )
    reset()
    message.value = 'Acordo salvo.'
    saved = true
  } catch {
    problem.value = 'Não foi possível salvar o acordo. Tente de novo.'
  } finally {
    busy.value = false
  }
  // Os campos ficam bloqueados ao gravar e perdem o foco: devolve ao primeiro.
  if (saved) await focusText()
}

async function toggle(agreement: CasaAgreement): Promise<void> {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  message.value = ''
  try {
    const { text, date, participantUids, active } = agreement
    await casa.saveAgreement(agreement, { text, date, participantUids, active: !active }, props.uid)
    if (editing.value?.id === agreement.id) reset()
    message.value = active ? 'Acordo arquivado.' : 'Acordo reativado.'
  } catch {
    problem.value = 'Não foi possível atualizar o acordo. Tente de novo.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    aria-labelledby="casa-acordos"
    class="space-y-4 rounded-lg border border-border bg-card p-5"
  >
    <h2 id="casa-acordos" class="text-base font-semibold">Acordos da casa</h2>
    <p class="text-sm text-muted-foreground">
      Só os participantes veem cada acordo.
      {{
        canEdit
          ? 'Dono e editores que participam podem alterá-lo.'
          : 'Você tem acesso de leitura neste espaço.'
      }}
      Acordos não mudam o cálculo das compras.
    </p>
    <p v-if="!casa.agreements" class="text-sm text-muted-foreground">
      Os acordos não estão disponíveis agora.
    </p>
    <template v-else>
      <form v-if="canEdit" class="space-y-3" @submit.prevent="save">
        <fieldset :disabled="busy" class="space-y-3">
          <legend class="sr-only">{{ editing ? 'Editar acordo' : 'Novo acordo' }}</legend>
          <div class="space-y-1">
            <label for="casa-acordo-texto" class="text-sm font-medium">Acordo</label>
            <textarea
              id="casa-acordo-texto"
              v-model="form.text"
              :class="areaClass"
              rows="3"
              maxlength="2000"
            />
          </div>
          <div class="w-44 space-y-1">
            <label for="casa-acordo-data" class="text-sm font-medium">Vale desde</label>
            <input id="casa-acordo-data" v-model="form.date" type="date" :class="fieldClass" />
          </div>
        </fieldset>
        <fieldset :disabled="busy">
          <legend class="text-sm font-medium">Participantes</legend>
          <div class="flex flex-wrap gap-x-4">
            <label class="flex min-h-9 items-center gap-2 text-sm pointer-coarse:min-h-11">
              <input type="checkbox" checked disabled />
              Você
            </label>
            <label
              v-for="other in others"
              :key="other"
              class="flex min-h-9 items-center gap-2 text-sm pointer-coarse:min-h-11"
            >
              <input v-model="form.others" type="checkbox" :value="other" />
              {{ nameOf(other) }}
            </label>
          </div>
          <p class="text-xs text-muted-foreground">
            Só aparece aqui quem tem a conta vinculada a uma pessoa da Casa.
          </p>
        </fieldset>
        <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
        <p v-if="message" role="status" class="text-sm">{{ message }}</p>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" :busy="busy">
            {{ editing ? 'Salvar alterações' : 'Adicionar acordo' }}
          </Button>
          <Button v-if="editing" variant="ghost" :disabled="busy" @click="reset">Cancelar</Button>
        </div>
      </form>

      <div v-for="group in groups" :key="group.title" class="space-y-1">
        <h3 class="text-sm font-semibold">{{ group.title }}</h3>
        <ul class="divide-y divide-border text-sm">
          <li v-for="agreement in group.items" :key="agreement.id" class="space-y-1 py-3">
            <p class="whitespace-pre-line break-words">{{ agreement.text }}</p>
            <p class="text-muted-foreground">
              Desde {{ dateText(agreement.date) }}, entre
              {{ agreement.participantUids.map(nameOf).join(', ') }}
            </p>
            <details v-if="agreement.history.length">
              <summary class="flex min-h-9 cursor-pointer items-center text-muted-foreground">
                Versões anteriores ({{ agreement.history.length }})
              </summary>
              <ul class="space-y-1 pb-1">
                <li v-for="(old, index) in agreement.history" :key="index" class="break-words">
                  <span class="text-muted-foreground">{{ dateText(old.date) }}:</span>
                  {{ old.text }}
                </li>
              </ul>
            </details>
            <div v-if="canEdit" class="flex flex-wrap gap-1">
              <Button
                v-if="agreement.active"
                variant="ghost"
                size="sm"
                :disabled="busy"
                :aria-label="`Editar acordo: ${shortText(agreement.text)}`"
                @click="edit(agreement)"
              >
                Editar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :disabled="busy"
                :aria-label="`${agreement.active ? 'Arquivar' : 'Reativar'} acordo: ${shortText(agreement.text)}`"
                @click="toggle(agreement)"
              >
                {{ agreement.active ? 'Arquivar' : 'Reativar' }}
              </Button>
            </div>
          </li>
        </ul>
      </div>
      <p v-if="!groups.length" class="text-sm text-muted-foreground">Nenhum acordo ainda.</p>
    </template>
  </section>
</template>
