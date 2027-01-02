import '@/core/config/zod-jitless'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './styles/main.css'

import App from './app/App.vue'
import { router } from './app/router'
import { unlockEmptyDates } from '@/shared/lib/webkit-dates'

const app = createApp(App)

app.use(createPinia())
app.use(router)

unlockEmptyDates()
app.mount('#app')
