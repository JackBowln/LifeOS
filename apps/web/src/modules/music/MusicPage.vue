<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useMusicStore } from '@/core/music/music.store'
import { distinctArtists, topArtists, topTracks } from '@/core/music/music.logic'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Música (ADR-052): histórico do ListenBrainz e repertório calculado sobre as escutas carregadas. */
const music = useMusicStore()
const username = ref('')
const formError = ref<string | null>(null)
const LISTEN_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const artists = computed(() => topArtists(music.listens))
const tracks = computed(() => topTracks(music.listens))
const artistCount = computed(() => distinctArtists(music.listens))

function whenText(seconds: number): string {
  return LISTEN_TIME.format(new Date(seconds * 1000))
}

async function connectAccount(): Promise<void> {
  formError.value = null
  const name = username.value.trim()
  if (name === '') {
    formError.value = 'Informe o usuário do ListenBrainz.'
    return
  }
  const connected = await music.connect(name)
  // Limpa só se o campo ainda tiver o valor enviado: a pessoa pode ter digitado outro enquanto salvava.
  if (connected && username.value.trim() === name) username.value = ''
}

onMounted(() => {
  void music.load()
})
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Música"
      description="Histórico de escuta do ListenBrainz. O repertório é calculado sobre as escutas carregadas."
    >
      <template #actions>
        <Button
          v-if="music.username"
          variant="outline"
          size="sm"
          :disabled="music.loading"
          @click="music.load"
        >
          Atualizar
        </Button>
      </template>
    </PageHeader>

    <p v-if="music.error" role="alert" class="text-sm text-destructive">{{ music.error }}</p>
    <p v-if="!music.loaded && music.loading" class="text-sm text-muted-foreground">Carregando…</p>

    <section
      v-if="music.loaded && !music.username"
      aria-labelledby="musica-conectar"
      class="space-y-3 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="musica-conectar" class="text-base font-semibold">Conectar ListenBrainz</h2>
      <p class="text-sm text-muted-foreground">
        Informe seu usuário público do ListenBrainz. Só ele é guardado: nenhuma senha ou token é
        pedido. As escutas ficam públicas por padrão no ListenBrainz, sob licença CC0.
      </p>
      <form class="flex flex-wrap items-end gap-2" novalidate @submit.prevent="connectAccount">
        <div class="space-y-1">
          <label for="musica-usuario" class="text-sm font-medium">Usuário no ListenBrainz</label>
          <input
            id="musica-usuario"
            v-model="username"
            type="text"
            maxlength="64"
            autocomplete="off"
            :class="fieldClass"
            class="w-56"
          />
        </div>
        <Button type="submit" size="sm" :disabled="music.loading">
          {{ music.loading ? 'Conectando…' : 'Conectar ListenBrainz' }}
        </Button>
      </form>
      <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
    </section>

    <template v-if="music.username">
      <section
        aria-labelledby="musica-resumo"
        class="space-y-2 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="musica-resumo" class="text-base font-semibold">Resumo</h2>
        <dl class="flex flex-wrap gap-x-8 gap-y-3 text-sm">
          <div>
            <dt class="text-muted-foreground">Conta</dt>
            <dd class="font-medium">{{ music.username }}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Escutas carregadas</dt>
            <dd class="font-medium">{{ music.listens.length }}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">Artistas diferentes</dt>
            <dd class="font-medium">{{ artistCount }}</dd>
          </div>
        </dl>
      </section>

      <div class="grid gap-6 md:grid-cols-2">
        <section
          aria-labelledby="musica-artistas"
          class="space-y-2 rounded-lg border border-border bg-card p-5"
        >
          <h2 id="musica-artistas" class="text-base font-semibold">Artistas mais tocados</h2>
          <ol v-if="artists.length" class="space-y-1 text-sm">
            <li v-for="item in artists" :key="item.artist" class="flex justify-between gap-2">
              <span>{{ item.artist }}</span>
              <span class="text-muted-foreground">{{ item.plays }}</span>
            </li>
          </ol>
          <p v-else class="text-sm text-muted-foreground">Nenhuma escuta carregada.</p>
        </section>

        <section
          aria-labelledby="musica-faixas"
          class="space-y-2 rounded-lg border border-border bg-card p-5"
        >
          <h2 id="musica-faixas" class="text-base font-semibold">Faixas mais tocadas</h2>
          <ol v-if="tracks.length" class="space-y-1 text-sm">
            <li
              v-for="item in tracks"
              :key="`${item.artist}-${item.track}`"
              class="flex justify-between gap-2"
            >
              <span
                >{{ item.track }}
                <span class="block text-xs text-muted-foreground">{{ item.artist }}</span></span
              >
              <span class="text-muted-foreground">{{ item.plays }}</span>
            </li>
          </ol>
          <p v-else class="text-sm text-muted-foreground">Nenhuma escuta carregada.</p>
        </section>
      </div>

      <section
        aria-labelledby="musica-historico"
        class="space-y-3 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="musica-historico" class="text-base font-semibold">Histórico</h2>
        <ul v-if="music.listens.length" class="divide-y divide-border text-sm">
          <li
            v-for="(listen, index) in music.listens"
            :key="`${listen.listenedAt}-${index}`"
            class="py-2"
          >
            <span class="font-medium">{{ listen.artist }}</span> — {{ listen.track }}
            <span class="block text-xs text-muted-foreground">{{
              whenText(listen.listenedAt)
            }}</span>
            <span v-if="listen.release" class="block text-xs text-muted-foreground">{{
              listen.release
            }}</span>
          </li>
        </ul>
        <p v-else-if="music.loaded" class="text-sm text-muted-foreground">Nenhuma escuta ainda.</p>
        <Button
          v-if="music.hasMore"
          variant="outline"
          size="sm"
          :disabled="music.loading"
          @click="music.loadMore"
        >
          {{ music.loading ? 'Carregando…' : 'Carregar mais' }}
        </Button>
      </section>
    </template>
  </div>
</template>
