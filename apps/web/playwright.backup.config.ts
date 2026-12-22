import base from './playwright.config'

/** Ensaio de backup (LIFE-53): apaga os emuladores inteiros, então não roda junto com os outros testes. */
export default { ...base, testDir: './e2e-backup', fullyParallel: false, workers: 1 }
