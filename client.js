/**
 * Tilda accounts — Client half.
 *
 * Two surfaces over the Host Config:
 *   - Settings → Tilda: add / remove / re-key accounts, choose the active one.
 *   - A composer chip: switch the active account without opening Settings.
 *
 * Both use the shipped `ctx.remote.settings` namespace; this plugin never sees a
 * token because the Host marks it `role('secret')`.
 */

window.__ModuleLoader__.load({
  id: 'dsh-tilda-accounts',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-tilda-accounts'
    const SETTINGS_NS = 'tilda-accounts'
    const MCP_URL = 'https://tilda.ru/api/mcp'
    const HELP_URL = 'https://help.tilda.cc/mcp'

    const EN = {
      nav: 'Tilda',
      title: 'Tilda accounts',
      desc: 'Client Tilda MCP accounts. The active account decides whose projects the agent works with.',
      hint: 'Create the key in Tilda: Profile → MCP server → New key (pick the project). The endpoint is fixed for every account.',
      endpoint: 'MCP endpoint:',
      help: 'Tilda instructions',
      empty: 'No accounts yet. Add the first one below.',
      addTitle: 'Add account',
      name: 'Account name',
      project: 'Project (optional)',
      namePlaceholder: 'e.g. Acme',
      projectPlaceholder: 'e.g. acme.ru',
      token: 'Key',
      tokenPlaceholder: 'key from the Tilda MCP page',
      add: 'Add',
      active: 'active',
      makeActive: 'Make active',
      replaceKey: 'Replace key',
      delete: 'Delete',
      confirmDelete: 'Delete for sure',
      cancel: 'Cancel',
      save: 'Save',
      keySet: 'key set',
      keyMissing: 'no key',
      noProject: 'no project',
      loading: 'Loading…',
      missing: 'The tilda-accounts plugin was not found in settings. Check that it is enabled.',
      errorPrefix: 'Error: ',
      errorName: 'Enter a name.',
      note: 'If the key is wrong, Tilda tools will not appear. Check with /tilda status in chat.',
      chipNone: 'no account',
      chipSwitch: 'Switch Tilda account',
      chipHint: 'Active Tilda account',
      chipNote: 'Switch applies to every session.',
      total: 'Accounts',
      searchPlaceholder: 'Search by name or project…',
      nothingFound: 'No accounts match the search.',
      show: 'Show',
      hide: 'Hide',
      addToggle: 'Add account',
      statusChecking: 'Checking…',
      statusOk: 'Connected',
      statusWarn: 'Connection error',
      statusOff: 'Not connected',
      toolsSuffix: 'tools',
      connection: 'Connection',
    }

    const RU = {
      nav: 'Tilda',
      title: 'Учётки Tilda',
      desc: 'Клиентские MCP-учётки Tilda. Активная учётка задаёт, с чьими проектами работает агент.',
      hint: 'Ключ создаётся в Тильде: Profile → MCP server → New key (выберите проект). MCP-адрес одинаковый для всех учёток.',
      endpoint: 'Адрес MCP:',
      help: 'Инструкция Тильды',
      empty: 'Пока нет ни одной учётки. Добавьте первую ниже.',
      addTitle: 'Добавить учётку',
      name: 'Название учётки',
      project: 'Проект (необязательно)',
      namePlaceholder: 'например, Acme',
      projectPlaceholder: 'например, acme.ru',
      token: 'Ключ',
      tokenPlaceholder: 'ключ со страницы MCP в Тильде',
      add: 'Добавить',
      active: 'активна',
      makeActive: 'Сделать активной',
      replaceKey: 'Заменить ключ',
      delete: 'Удалить',
      confirmDelete: 'Точно удалить',
      cancel: 'Отмена',
      save: 'Сохранить',
      keySet: 'ключ задан',
      keyMissing: 'ключ не задан',
      noProject: 'проект не указан',
      loading: 'Загрузка…',
      missing: 'Плагин tilda-accounts не найден среди настроек. Проверьте, что он включён.',
      errorPrefix: 'Ошибка: ',
      errorName: 'Укажите название.',
      note: 'Если ключ неверный, инструменты Tilda не появятся. Проверить: /tilda status в чате.',
      chipNone: 'учётка не выбрана',
      chipSwitch: 'Переключить учётку Tilda',
      chipHint: 'Активная учётка Tilda',
      chipNote: 'Переключение действует на все сессии.',
      total: 'Учётки',
      searchPlaceholder: 'Поиск по названию или проекту…',
      nothingFound: 'Ничего не найдено.',
      show: 'Показать',
      hide: 'Скрыть',
      addToggle: 'Добавить учётку',
      statusChecking: 'Проверяем…',
      statusOk: 'Подключено',
      statusWarn: 'Ошибка подключения',
      statusOff: 'Нет подключения',
      toolsSuffix: 'инструментов',
      connection: 'Подключение',
    }

    const DICTS = { en: EN, ru: RU }
    let activeLocale = 'en'

    function translate(key) {
      const dict = DICTS[activeLocale] || EN
      return typeof dict[key] === 'string' ? dict[key] : typeof EN[key] === 'string' ? EN[key] : key
    }

    /* ------------------------------------------------------------------- data */

    function unwrap(result) {
      if (result && typeof result === 'object' && result.ok === false) {
        const error = result.error || {}
        throw new Error(error.message || error.code || 'settings request failed')
      }
      if (result && typeof result === 'object' && result.ok === true && 'value' in result) return result.value
      return result
    }

    function findNamespace(view) {
      const namespaces = view && Array.isArray(view.namespaces) ? view.namespaces : []
      return (
        namespaces.find((entry) => entry && entry.ns === SETTINGS_NS) ||
        namespaces.find((entry) => entry && typeof entry.ns === 'string' && entry.ns.endsWith(`:${SETTINGS_NS}`)) ||
        namespaces.find((entry) => entry && entry.value && Array.isArray(entry.value.accounts)) ||
        undefined
      )
    }

    async function loadSettings(ctx) {
      const view = unwrap(await ctx.remote.settings.describe())
      const namespace = findNamespace(view)
      if (!namespace) return { missing: true }
      const value = namespace.value && typeof namespace.value === 'object' ? namespace.value : {}
      return {
        ns: namespace.ns,
        accounts: Array.isArray(value.accounts) ? value.accounts : [],
        activeId: typeof value.activeId === 'string' ? value.activeId : '',
        revision: typeof namespace.revision === 'number' ? namespace.revision : 0,
        secrets: Array.isArray(namespace.secrets) ? namespace.secrets : [],
      }
    }

    async function mutateSettings(ctx, data, ops) {
      return unwrap(await ctx.remote.settings.mutate(data.ns, ops, data.revision))
    }

    async function fetchHostStatus() {
      try {
        const response = await fetch('/_tilda-accounts/status', {
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
        })
        if (!response.ok) return null
        const payload = await response.json()
        return payload && payload.ok === true ? payload : null
      } catch {
        return null
      }
    }

    function useTilda(ops) {
      const [state, setState] = React.useState({ status: 'loading' })
      const alive = React.useRef(true)
      const reload = React.useCallback(async () => {
        try {
          const data = await ops.load()
          let host = null
          try {
            host = await ops.status()
          } catch {
            host = null
          }
          if (!alive.current) return
          if (data && data.missing) setState({ status: 'missing' })
          else setState({ status: 'ready', data, host })
        } catch (error) {
          if (!alive.current) return
          setState({ status: 'error', error: String((error && error.message) || error) })
        }
      }, [ops])
      React.useEffect(() => {
        alive.current = true
        void reload()
        const off = ops.onChange((ns) => {
          if (
            typeof ns === 'string' &&
            ns.length > 0 &&
            ns !== SETTINGS_NS &&
            !ns.endsWith(`:${SETTINGS_NS}`)
          ) {
            return
          }
          void reload()
        })
        return () => {
          alive.current = false
          if (typeof off === 'function') off()
        }
      }, [ops, reload])
      React.useEffect(() => {
        const tick = () => {
          if (document.visibilityState !== 'hidden') void reload()
        }
        const timer = setInterval(tick, 10000)
        document.addEventListener('visibilitychange', tick)
        return () => {
          clearInterval(timer)
          document.removeEventListener('visibilitychange', tick)
        }
      }, [reload])
      return { state, reload }
    }

    function hasSecret(data, index) {
      return data.secrets.some(
        (secret) =>
          Array.isArray(secret.path) &&
          secret.path[0] === 'accounts' &&
          String(secret.path[1]) === String(index) &&
          secret.path[2] === 'token' &&
          secret.set === true,
      )
    }

    function errorText(error) {
      return String((error && error.message) || error || '')
    }

    /* ------------------------------------------------------------------ styles */

    const CSS = `
.ta-section { width: 100%; max-width: 820px; display: flex; flex-direction: column; gap: 14px; color: var(--dsw-alias-label-primary); }
.ta-hero { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 16px; border: 0.5px solid var(--dsw-alias-settings-card-stroke); border-radius: var(--dsw-radius-xl); background: var(--dsw-alias-settings-card-fill); }
.ta-hero-icon { flex: none; width: 42px; height: 42px; border-radius: 12px; background: #1a1a1a; color: #ffffff; display: flex; align-items: center; justify-content: center; }
.ta-hero-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1 1 240px; }
.ta-title { font-size: 19px; font-weight: 600; line-height: 26px; letter-spacing: -0.01em; }
.ta-desc { color: var(--dsw-alias-label-tertiary); font-size: 13px; line-height: 19px; }
.ta-status { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 12px; line-height: 18px; white-space: nowrap; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); }
.ta-status-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--dsw-alias-label-tertiary); flex: none; }
.ta-status-ok { color: #146c43; border-color: color-mix(in srgb, #16a34a 35%, transparent); background: color-mix(in srgb, #16a34a 9%, transparent); }
.ta-status-ok .ta-status-dot { background: #16a34a; }
.ta-status-warn { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); }
.ta-status-warn .ta-status-dot { background: var(--dsw-alias-state-error-primary); }
.ta-hint-card { display: flex; flex-direction: column; gap: 4px; padding: 10px 14px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); border: 0.5px solid var(--dsw-alias-border-l3); }
.ta-hint-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.ta-endpoint { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); border: 0.5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-sm); padding: 1px 6px; }
.ta-link { color: var(--dsw-alias-state-business-primary); text-decoration: none; font-size: 13px; }
.ta-link:hover { text-decoration: underline; }
.ta-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ta-total { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.ta-search { box-sizing: border-box; height: 30px; width: 240px; max-width: 55%; padding: 0 12px; border-radius: 999px; border: 0.5px solid var(--dsw-alias-border-l4); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; outline: none; }
.ta-search:focus-visible { border-color: var(--dsw-alias-state-business-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 18%, transparent); }
.ta-error { color: var(--dsw-alias-state-error-primary); font-size: 13px; line-height: 20px; }
.ta-note { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.ta-empty { color: var(--dsw-alias-label-tertiary); font-size: 13px; line-height: 20px; padding: 18px; border: 1px dashed var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-xl); text-align: center; }
.ta-list { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }
.ta-card { display: flex; align-items: flex-start; gap: 12px; border: 0.5px solid var(--dsw-alias-settings-card-stroke); background: var(--dsw-alias-settings-card-fill); border-radius: var(--dsw-radius-xl); padding: 12px 14px; }
.ta-card[data-active="true"] { border-color: var(--dsw-alias-state-business-primary); box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-business-primary) 20%, transparent); }
.ta-avatar { flex: none; display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; background: var(--dsw-alias-bg-layer-1); border: 0.5px solid var(--dsw-alias-border-l3); color: var(--dsw-alias-label-secondary); font-size: 14px; line-height: 1; font-weight: 600; }
.ta-card[data-active="true"] .ta-avatar { background: var(--dsw-alias-state-business-primary); border-color: transparent; color: #fff; }
.ta-card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ta-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.ta-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ta-name-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ta-name { font-size: 14px; line-height: 22px; font-weight: 500; overflow-wrap: anywhere; }
.ta-badge { font-size: 11px; line-height: 16px; padding: 1px 7px; border-radius: 999px; color: var(--dsw-alias-state-business-primary); border: 1px solid var(--dsw-alias-state-business-primary); }
.ta-meta { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.ta-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.ta-btn { font: inherit; font-size: 12px; line-height: 18px; padding: 4px 10px; border-radius: var(--dsw-radius-sm); border: 1px solid var(--dsw-alias-border-l3); background: transparent; color: var(--dsw-alias-label-primary); cursor: pointer; white-space: nowrap; }
.ta-btn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.ta-btn:focus-visible { outline: none; box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 30%, transparent); }
.ta-btn:disabled { opacity: 0.5; cursor: default; }
.ta-btn[data-primary="true"] { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }
.ta-btn[data-solid="true"] { background: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); color: #fff; }
.ta-btn[data-danger="true"] { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.ta-token { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.ta-token input { flex: 1 1 180px; min-width: 0; height: 30px; padding: 0 10px; border-radius: var(--dsw-radius-md); border: 0.5px solid var(--dsw-alias-border-l4); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; outline: none; }
.ta-token input:focus-visible { border-color: var(--dsw-alias-state-business-primary); }
.ta-add-btn { align-self: flex-start; font: inherit; font-size: 13px; line-height: 20px; padding: 6px 14px; border-radius: 999px; border: 1px dashed var(--dsw-alias-border-l3); background: transparent; color: var(--dsw-alias-label-primary); cursor: pointer; }
.ta-add-btn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.ta-form { display: flex; flex-direction: column; gap: 10px; border: 0.5px solid var(--dsw-alias-settings-card-stroke); background: var(--dsw-alias-settings-card-fill); border-radius: var(--dsw-radius-xl); padding: 14px; }
.ta-form-title { font-size: 13px; line-height: 20px; font-weight: 500; }
.ta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.ta-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.ta-field-wide { grid-column: 1 / -1; }
.ta-field > span { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.ta-field input { box-sizing: border-box; width: 100%; height: 32px; padding: 0 10px; border-radius: var(--dsw-radius-md); border: 0.5px solid var(--dsw-alias-border-l4); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; outline: none; }
.ta-field input:focus-visible { border-color: var(--dsw-alias-state-business-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-business-primary) 18%, transparent); }
.ta-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.ta-hint { color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.ta-chip-wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; pointer-events: auto; }
.ta-chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11.5px; line-height: 16px; cursor: pointer; user-select: none; white-space: nowrap; }
.ta-chip:hover { border-color: var(--dsw-alias-border-l3); }
.ta-chip-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--dsw-alias-state-business-primary); flex: none; }
.ta-chip-dot[data-state="ok"] { background: #16a34a; }
.ta-chip-dot[data-state="warn"] { background: #d97706; }
.ta-panel { box-sizing: border-box; width: 300px; max-width: calc(100vw - 48px); padding: 8px; border-radius: 10px; display: flex; flex-direction: column; gap: 4px; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l1); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18); }
.ta-option { display: flex; flex-direction: column; gap: 1px; text-align: left; border: none; background: transparent; border-radius: var(--dsw-radius-md); padding: 7px 9px; cursor: pointer; color: var(--dsw-alias-label-primary); font: inherit; }
.ta-option:hover { background: var(--dsw-alias-interactive-bg-hover); }
.ta-option[data-active="true"] { background: var(--dsw-alias-interactive-bg-hover); }
.ta-option-name { font-size: 12.5px; line-height: 18px; display: flex; align-items: center; gap: 6px; }
.ta-option-check { color: var(--dsw-alias-state-business-primary); font-size: 11px; }
.ta-option-meta { color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; }
.ta-panel-note { color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; padding: 2px 9px 4px; }
.ta-panel-status { display: flex; align-items: center; gap: 6px; color: var(--dsw-alias-label-tertiary); font-size: 11px; line-height: 16px; padding: 4px 9px 2px; border-top: 1px solid var(--dsw-alias-border-l1); margin-top: 4px; }
.ta-mainpage { box-sizing: border-box; width: 100%; height: 100%; overflow: auto; padding: 28px 24px 48px; }
.ta-mainpage-inner { display: flex; justify-content: center; }
.ta-sidebar-trailing { display: inline-flex; align-items: center; gap: 6px; min-width: 0; color: var(--dsw-alias-label-tertiary); font-size: 12px; }
.ta-sidebar-name { max-width: 86px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 560px) { .ta-grid { grid-template-columns: 1fr; } .ta-actions { justify-content: flex-start; } .ta-search { width: 100%; max-width: none; } .ta-toolbar { flex-wrap: wrap; } }
`

    function installStyle(ctx) {
      const existing = document.querySelector('style[data-plugin="dsh-tilda-accounts"]')
      if (existing) existing.remove()
      const style = document.createElement('style')
      style.dataset.plugin = 'dsh-tilda-accounts'
      style.textContent = CSS
      document.head.appendChild(style)
      ctx.effect(() => () => style.remove(), 'tilda-accounts:style')
    }

    /* ---------------------------------------------------------------- settings */

    function TildaSettingsPage(props) {
      const t = props.t
      const ops = props.ops
      const { state, reload } = useTilda(ops)
      const [form, setForm] = React.useState({ name: '', project: '', token: '' })
      const [busy, setBusy] = React.useState(false)
      const [actionError, setActionError] = React.useState('')
      const [editing, setEditing] = React.useState(null)
      const [tokenDraft, setTokenDraft] = React.useState('')
      const [confirming, setConfirming] = React.useState(null)
      const [query, setQuery] = React.useState('')
      const [adding, setAdding] = React.useState(false)
      const [showNewToken, setShowNewToken] = React.useState(false)
      const [showEditToken, setShowEditToken] = React.useState(false)

      const data = state.status === 'ready' ? state.data : undefined
      const accounts = data ? data.accounts : []

      const run = async (nextOps) => {
        if (!data) return false
        setBusy(true)
        setActionError('')
        try {
          await ops.mutate(data, nextOps)
          await reload()
          return true
        } catch (error) {
          setActionError(errorText(error))
          return false
        } finally {
          setBusy(false)
        }
      }

      const switchTo = (id) => {
        void run([{ op: 'set', path: ['activeId'], value: id }])
      }

      const remove = (index) => {
        const account = accounts[index]
        if (!account) return
        const remaining = accounts.filter((_entry, position) => position !== index)
        const next = [{ op: 'unset', path: ['accounts', String(index)] }]
        if (data.activeId === account.id) {
          next.push({ op: 'set', path: ['activeId'], value: remaining[0] ? remaining[0].id : '' })
        }
        setConfirming(null)
        void run(next)
      }

      const add = async () => {
        const name = form.name.trim()
        if (!name) {
          setActionError(t('errorName'))
          return
        }
        const id = `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        const value = { id, name, project: form.project.trim(), token: form.token.trim() }
        const next = [{ op: 'set', path: ['accounts', String(accounts.length)], value }]
        if (!data.activeId) next.push({ op: 'set', path: ['activeId'], value: id })
        const ok = await run(next)
        if (ok) {
          setForm({ name: '', project: '', token: '' })
          setAdding(false)
          setShowNewToken(false)
        }
      }

      const saveToken = async (index) => {
        const value = tokenDraft.trim()
        if (!value) return
        const ok = await run([{ op: 'set', path: ['accounts', String(index), 'token'], value }])
        if (ok) {
          setEditing(null)
          setTokenDraft('')
          setShowEditToken(false)
        }
      }

      if (state.status === 'loading') {
        return h('div', { className: 'ta-section' }, h('div', { className: 'ta-note' }, t('loading')))
      }
      if (state.status === 'missing') {
        return h('div', { className: 'ta-section' }, h('div', { className: 'ta-error' }, t('missing')))
      }
      if (state.status === 'error') {
        return h('div', { className: 'ta-section' }, h('div', { className: 'ta-error' }, t('errorPrefix') + state.error))
      }

      const host = state.host || null
      const statusClass =
        host === null
          ? 'ta-status'
          : host.connected
            ? 'ta-status ta-status-ok'
            : 'ta-status ta-status-warn'
      const statusText = host
        ? host.connected
          ? t('statusOk') + (host.toolCount ? ' · ' + String(host.toolCount) + ' ' + t('toolsSuffix') : '')
          : host.error
            ? t('statusWarn')
            : t('statusOff')
        : t('statusChecking')

      const header = h(
        'div',
        { className: 'ta-hero' },
        h('div', { className: 'ta-hero-icon', 'aria-hidden': true }, h(TildaMark, { size: 26 })),
        h(
          'div',
          { className: 'ta-hero-text' },
          h('div', { className: 'ta-title' }, t('title')),
          h('div', { className: 'ta-desc' }, t('desc')),
        ),
        h(
          'span',
          { className: statusClass, title: host && host.error ? host.error : undefined },
          h('span', { className: 'ta-status-dot', 'aria-hidden': true }),
          statusText,
        ),
      )

      const hint = h(
        'div',
        { className: 'ta-hint-card' },
        h(
          'div',
          { className: 'ta-hint-row' },
          h('span', { className: 'ta-note' }, t('hint')),
          h('a', { className: 'ta-link', href: HELP_URL, target: '_blank', rel: 'noreferrer' }, t('help')),
        ),
        h(
          'div',
          { className: 'ta-hint-row' },
          h('span', { className: 'ta-note' }, t('endpoint') + ' ', h('code', { className: 'ta-endpoint' }, MCP_URL)),
        ),
      )

      const normalizedQuery = query.trim().toLowerCase()
      const shown = accounts
        .map((account, index) => ({ account, index }))
        .filter(
          ({ account }) =>
            !normalizedQuery ||
            [account.name, account.project, account.id].some((value) =>
              String(value || '').toLowerCase().includes(normalizedQuery),
            ),
        )

      const toolbar = accounts.length
        ? h(
            'div',
            { className: 'ta-toolbar' },
            h('span', { className: 'ta-total' }, `${t('total')}: ${String(accounts.length)}`),
            h('input', {
              className: 'ta-search',
              type: 'search',
              value: query,
              placeholder: t('searchPlaceholder'),
              'aria-label': t('searchPlaceholder'),
              onChange: (event) => setQuery(event.target.value),
            }),
          )
        : null

      const cards = accounts.length
        ? shown.length
          ? h(
              'ul',
              { className: 'ta-list' },
              shown.map(({ account, index }) => {
                const active = account.id === data.activeId
                const secret = hasSecret(data, index)
                const initial =
                  String(account.name || account.id || '?').trim().slice(0, 1).toUpperCase() || '?'
                return h(
                  'li',
                  { className: 'ta-card', key: account.id, 'data-active': active ? 'true' : 'false' },
                  h('div', { className: 'ta-avatar', 'aria-hidden': true }, initial),
                  h(
                    'div',
                    { className: 'ta-card-main' },
                    h(
                      'div',
                      { className: 'ta-row' },
                      h(
                        'div',
                        { className: 'ta-main' },
                        h(
                          'div',
                          { className: 'ta-name-row' },
                          h('span', { className: 'ta-name' }, account.name || account.id),
                          active ? h('span', { className: 'ta-badge' }, t('active')) : null,
                        ),
                        h(
                          'span',
                          { className: 'ta-meta' },
                          `${account.project ? account.project : t('noProject')} · ${
                            secret ? t('keySet') : t('keyMissing')
                          }`,
                        ),
                      ),
                      h(
                        'div',
                        { className: 'ta-actions' },
                        active
                          ? null
                          : h(
                              'button',
                              {
                                type: 'button',
                                className: 'ta-btn',
                                'data-primary': 'true',
                                disabled: busy,
                                onClick: () => switchTo(account.id),
                              },
                              t('makeActive'),
                            ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'ta-btn',
                            disabled: busy,
                            onClick: () => {
                              setEditing(editing === index ? null : index)
                              setTokenDraft('')
                              setShowEditToken(false)
                              setConfirming(null)
                            },
                          },
                          t('replaceKey'),
                        ),
                        confirming === account.id
                          ? h(
                              'button',
                              {
                                type: 'button',
                                className: 'ta-btn',
                                'data-danger': 'true',
                                disabled: busy,
                                onClick: () => remove(index),
                              },
                              t('confirmDelete'),
                            )
                          : h(
                              'button',
                              {
                                type: 'button',
                                className: 'ta-btn',
                                disabled: busy,
                                onClick: () => {
                                  setConfirming(account.id)
                                  setEditing(null)
                                },
                              },
                              t('delete'),
                            ),
                      ),
                    ),
                    editing === index
                      ? h(
                          'div',
                          { className: 'ta-token' },
                          h('input', {
                            type: showEditToken ? 'text' : 'password',
                            autoComplete: 'off',
                            placeholder: t('token'),
                            value: tokenDraft,
                            'aria-label': t('token'),
                            onChange: (event) => setTokenDraft(event.target.value),
                          }),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'ta-btn',
                              disabled: busy,
                              onClick: () => setShowEditToken((value) => !value),
                            },
                            showEditToken ? t('hide') : t('show'),
                          ),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'ta-btn',
                              'data-solid': 'true',
                              disabled: busy || !tokenDraft.trim(),
                              onClick: () => void saveToken(index),
                            },
                            t('save'),
                          ),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'ta-btn',
                              disabled: busy,
                              onClick: () => {
                                setEditing(null)
                                setTokenDraft('')
                                setShowEditToken(false)
                              },
                            },
                            t('cancel'),
                          ),
                        )
                      : null,
                  ),
                )
              }),
            )
          : h('div', { className: 'ta-empty' }, t('nothingFound'))
        : h('div', { className: 'ta-empty' }, t('empty'))

      const formView = adding
        ? h(
            'div',
            { className: 'ta-form' },
            h('div', { className: 'ta-form-title' }, t('addTitle')),
            h(
              'div',
              { className: 'ta-grid' },
              h(
                'label',
                { className: 'ta-field' },
                h('span', null, t('name')),
                h('input', {
                  value: form.name,
                  placeholder: t('namePlaceholder'),
                  onChange: (event) => setForm({ ...form, name: event.target.value }),
                }),
              ),
              h(
                'label',
                { className: 'ta-field' },
                h('span', null, t('project')),
                h('input', {
                  value: form.project,
                  placeholder: t('projectPlaceholder'),
                  onChange: (event) => setForm({ ...form, project: event.target.value }),
                }),
              ),
              h(
                'label',
                { className: 'ta-field ta-field-wide' },
                h('span', null, t('token')),
                h(
                  'div',
                  { className: 'ta-token' },
                  h('input', {
                    type: showNewToken ? 'text' : 'password',
                    autoComplete: 'off',
                    value: form.token,
                    placeholder: t('tokenPlaceholder'),
                    'aria-label': t('token'),
                    onChange: (event) => setForm({ ...form, token: event.target.value }),
                  }),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'ta-btn',
                      onClick: () => setShowNewToken((value) => !value),
                    },
                    showNewToken ? t('hide') : t('show'),
                  ),
                ),
              ),
            ),
            h(
              'div',
              { className: 'ta-foot' },
              h('span', { className: 'ta-hint' }, t('note')),
              h(
                'div',
                { className: 'ta-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'ta-btn',
                    disabled: busy,
                    onClick: () => {
                      setAdding(false)
                      setForm({ name: '', project: '', token: '' })
                      setShowNewToken(false)
                    },
                  },
                  t('cancel'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'ta-btn',
                    'data-solid': 'true',
                    disabled: busy || !form.name.trim(),
                    onClick: () => void add(),
                  },
                  t('add'),
                ),
              ),
            ),
          )
        : h(
            'button',
            { type: 'button', className: 'ta-add-btn', onClick: () => setAdding(true) },
            '+ ' + t('addToggle'),
          )

      return h(
        'div',
        { className: 'ta-section' },
        header,
        hint,
        actionError ? h('div', { className: 'ta-error' }, t('errorPrefix') + actionError) : null,
        toolbar,
        cards,
        formView,
      )
    }

    /* -------------------------------------------------------------------- chip */

    function TildaChip(props) {
      const t = props.t
      const ops = props.ops
      const { state } = useTilda(ops)
      const [open, setOpen] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState('')
      const rootRef = React.useRef(null)

      React.useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          const root = rootRef.current
          const target = event.target
          if (root && target && typeof root.contains === 'function' && root.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])

      if (state.status !== 'ready') return null
      const data = state.data
      if (!data.accounts.length) return null
      const active = data.accounts.find((account) => account.id === data.activeId)

      const switchTo = async (id) => {
        setBusy(true)
        setError('')
        try {
          await ops.mutate(data, [{ op: 'set', path: ['activeId'], value: id }])
          setOpen(false)
        } catch (failure) {
          setError(errorText(failure))
        } finally {
          setBusy(false)
        }
      }

      const host = state.host || null
      const dotState = host === null ? 'idle' : host.connected ? 'ok' : 'warn'
      const hostLine = host
        ? host.connected
          ? t('statusOk') + (host.toolCount ? ' · ' + String(host.toolCount) + ' ' + t('toolsSuffix') : '')
          : host.error
            ? host.error
            : t('statusOff')
        : t('statusChecking')
      const chipTitle = host
        ? t('chipHint') + ' · ' + hostLine
        : t('chipHint')

      return h(
        'div',
        { ref: rootRef, className: 'ta-chip-wrap' },
        h(
          'button',
          {
            type: 'button',
            className: 'ta-chip',
            title: chipTitle,
            'aria-expanded': open,
            onClick: () => setOpen((value) => !value),
          },
          h('span', { className: 'ta-chip-dot', 'data-state': dotState, 'aria-hidden': true }),
          h('span', null, `Tilda · ${active ? active.name : t('chipNone')}`),
        ),
        open
          ? h(
              'div',
              { className: 'ta-panel', role: 'group', 'aria-label': t('chipSwitch') },
              data.accounts.map((account) => {
                const isActive = account.id === data.activeId
                return h(
                  'button',
                  {
                    type: 'button',
                    className: 'ta-option',
                    key: account.id,
                    'data-active': isActive ? 'true' : 'false',
                    disabled: busy || isActive,
                    onClick: () => void switchTo(account.id),
                  },
                  h(
                    'span',
                    { className: 'ta-option-name' },
                    isActive ? h('span', { className: 'ta-option-check', 'aria-hidden': true }, '✓') : null,
                    h('span', null, account.name || account.id),
                  ),
                  h(
                    'span',
                    { className: 'ta-option-meta' },
                    `${account.project ? account.project : t('noProject')}${isActive ? ` · ${t('active')}` : ''}`,
                  ),
                )
              }),
              h(
                'div',
                { className: 'ta-panel-status' },
                h('span', { className: 'ta-chip-dot', 'data-state': dotState, 'aria-hidden': true }),
                h('span', null, hostLine),
              ),
              error ? h('div', { className: 'ta-panel-note ta-error' }, error) : null,
              h('div', { className: 'ta-panel-note' }, t('chipNote')),
            )
          : null,
      )
    }

    function TildaMark(props) {
      const size = (props && props.size) || 16
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 560 560', fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M290,258.59V393.44H264.81V249.12Z' }),
        h('path', { d: 'M189.47,246c0-34.49,18.81-53.29,40.85-53.29s25.15,3.11,50.18,15.69,31.38,15.69,44,15.69,18.8-9.47,18.8-28.27h21.91c3.11,37.6-18.8,53.29-40.84,53.29s-28.27-3.11-50.18-15.69-28.27-15.69-40.85-15.69-18.8,9.47-21.91,31.38Z' }),
        h('path', { d: 'M280.5,475C173.27,475,86,387.73,86,280.5S173.27,86,280.5,86,475,173.27,475,280.5,387.73,475,280.5,475Zm0-376.42c-100.36,0-181.92,81.56-181.92,181.92S180.14,462.42,280.5,462.42,462.42,380.86,462.42,280.5,380.86,98.58,280.5,98.58Z' }),
      )
    }

    function TildaSidebarIcon(props) {
      return h(TildaMark, { size: (props && props.size) || 16 })
    }

    function TildaSidebarTrailing(props) {
      const t = props.t
      const { state } = useTilda(props.ops)
      const host = state.status === 'ready' ? state.host : null
      if (!host) return null
      const name = host.account && host.account.name ? String(host.account.name) : ''
      const connected = !!host.connected
      const label = name + (name ? ' · ' : '') + (connected ? t('statusOk') : host.error ? t('statusWarn') : t('statusOff'))
      return h(
        'span',
        { className: 'ta-sidebar-trailing', title: label },
        h('span', { className: 'ta-chip-dot', 'data-state': connected ? 'ok' : 'warn', 'aria-hidden': 'true' }),
        props.wide && name ? h('span', { className: 'ta-sidebar-name' }, name) : null,
      )
    }

    function TildaMainPage(props) {
      return h(
        'div',
        { className: 'ta-mainpage' },
        h('div', { className: 'ta-mainpage-inner' }, h(TildaSettingsPage, props)),
      )
    }

    /* ------------------------------------------------------------------ plugin */

    function apply(ctx) {
      installStyle(ctx)

      const locale = ctx.get('locale')
      if (locale) {
        const register = (id, dict) => {
          try {
            return locale.register(NS, id, dict)
          } catch {
            return () => {}
          }
        }
        ctx.effect(() => register('en', EN), 'tilda-accounts:locale-en')
        ctx.effect(() => register('ru', RU), 'tilda-accounts:locale-ru')
        ctx.effect(() => {
          const sync = () => {
            const snapshot = locale.getSnapshot()
            const id = String((snapshot && snapshot.active) || 'en').split('-')[0].toLowerCase()
            activeLocale = DICTS[id] ? id : 'en'
          }
          sync()
          return locale.subscribe(sync)
        }, 'tilda-accounts:locale-active')
      }

      const ops = {
        load: () => loadSettings(ctx),
        status: fetchHostStatus,
        mutate: (data, nextOps) => mutateSettings(ctx, data, nextOps),
        onChange: (callback) => {
          try {
            return ctx.remote.$on('settings/document-updated', callback)
          } catch {
            return () => {}
          }
        },
      }
      const injected = () => ({ t: translate, ops })

      ctx.slots.inject('settings.section', () =>
        ctx.slots.register(
          {
            name: 'settings.section',
            id: 'tilda',
            order: 30,
            label: () => translate('nav'),
            inject: injected,
          },
          TildaSettingsPage,
        ),
      )

      ctx.slots.inject('conversation.composer.dock', () =>
        ctx.slots.register(
          {
            name: 'conversation.composer.dock',
            id: 'tilda-account',
            order: 3,
            inject: injected,
          },
          TildaChip,
        ),
      )

      const panelId = 'tilda-accounts'
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: panelId,
            order: 30,
            label: () => translate('nav'),
          },
          TildaSidebarIcon,
        ),
      )
      ctx.slots.inject('sidebar.panellist.trailing', () =>
        ctx.slots.register(
          {
            name: 'sidebar.panellist.trailing',
            id: panelId,
            inject: injected,
          },
          TildaSidebarTrailing,
        ),
      )
      ctx.slots.inject('main', () =>
        ctx.slots.register(
          {
            name: 'main',
            key: panelId,
            inject: injected,
          },
          TildaMainPage,
        ),
      )
    }

    return {
      NS,
      apply,
      inject: ['slots', 'locale', 'remote', 'remote.settings'],
    }
  },
})
