/** Só as partes da API do Chrome que a extensão usa. */
declare namespace chrome {
  namespace tabs {
    interface Tab {
      id?: number
      url?: string
      title?: string
    }
    function query(info: { active: boolean; currentWindow: boolean }): Promise<Tab[]>
    function create(info: { url: string }): Promise<Tab>
  }
  namespace scripting {
    function executeScript<T>(injection: {
      target: { tabId: number }
      func: () => T
    }): Promise<{ result?: T }[]>
  }
}
