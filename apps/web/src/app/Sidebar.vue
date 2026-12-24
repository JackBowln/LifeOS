<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next'
import { MODULE_GROUPS, MODULES, isAvailable } from '@/modules/registry'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { cn } from '@/shared/lib/cn'
import ModuleIcon from '@/shared/ui/ModuleIcon.vue'
import SpaceSwitcher from './SpaceSwitcher.vue'

const preferences = usePreferencesStore()
const collapsed = computed(() => preferences.prefs.sidebarCollapsed)

function toggle(): void {
  preferences.toggleSidebar()
}
</script>

<template>
  <aside
    :class="
      cn(
        'flex flex-col border-r border-border bg-card transition-[width] duration-200 motion-reduce:transition-none',
        collapsed ? 'w-18' : 'w-64',
      )
    "
  >
    <div class="flex h-16 items-center justify-between gap-2 px-4">
      <RouterLink
        to="/hoje"
        class="flex min-w-0 items-center gap-2 rounded-md font-semibold tracking-tight"
      >
        <img src="/icon.svg" alt="" class="size-8 shrink-0" width="32" height="32" />
        <span v-if="!collapsed" class="truncate">LifeOS</span>
      </RouterLink>
      <button
        type="button"
        class="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        :aria-expanded="!collapsed"
        aria-controls="sidebar-nav"
        :aria-label="collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'"
        :title="
          collapsed ? 'Expandir menu (Ctrl ou Cmd+Shift+S)' : 'Recolher menu (Ctrl ou Cmd+Shift+S)'
        "
        aria-keyshortcuts="Control+Shift+S Meta+Shift+S"
        @click="toggle"
      >
        <PanelLeftOpen v-if="collapsed" class="size-4" aria-hidden="true" />
        <PanelLeftClose v-else class="size-4" aria-hidden="true" />
      </button>
    </div>

    <div v-if="!collapsed" class="px-2 pb-3">
      <SpaceSwitcher />
    </div>

    <nav id="sidebar-nav" aria-label="Módulos" class="flex-1 space-y-5 overflow-y-auto px-2 pb-4">
      <div v-for="group in MODULE_GROUPS" :key="group.id" class="space-y-1">
        <p v-if="!collapsed" class="px-2 pb-1 text-xs font-medium text-muted-foreground">
          {{ group.label }}
        </p>
        <ul class="space-y-0.5">
          <li v-for="module in MODULES.filter((m) => m.group === group.id)" :key="module.id">
            <RouterLink
              :to="module.path"
              :title="collapsed ? module.label : undefined"
              :aria-label="collapsed ? module.label : undefined"
              class="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm text-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
            >
              <ModuleIcon :icon="module.icon" :hue="module.hue" />
              <span
                v-if="!collapsed"
                class="flex min-w-0 flex-1 items-center justify-between gap-2"
              >
                <span class="truncate">{{ module.label }}</span>
                <span
                  v-if="!isAvailable(module)"
                  class="shrink-0 rounded-sm bg-muted px-1.5 text-[10px] font-medium text-muted-foreground"
                >
                  Em breve
                </span>
              </span>
            </RouterLink>
          </li>
        </ul>
      </div>
    </nav>
  </aside>
</template>
