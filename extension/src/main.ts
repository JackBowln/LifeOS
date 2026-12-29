import { createApp } from 'vue'
import './popup.css'
import PopupPage from './PopupPage.vue'

document.documentElement.classList.toggle(
  'dark',
  window.matchMedia('(prefers-color-scheme: dark)').matches,
)
createApp(PopupPage).mount('#app')
