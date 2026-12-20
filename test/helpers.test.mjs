import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TILDA_MCP_URL,
  accountSignature,
  authHeaderValue,
  buildMcpConfig,
  cleanText,
  normalizeAccounts,
  parseTildaCommand,
  resolveAccount,
  safeErrorMessage,
} from '../helpers.js'

test('normalizeAccounts trims, drops empty ids and deduplicates', () => {
  const list = normalizeAccounts([
    { id: ' a ', name: '  Acme  ', project: ' acme.ru ', token: ' t ' },
    { id: 'a', name: 'duplicate' },
    { id: '', name: 'no id' },
    null,
  ])
  assert.deepEqual(list, [{ id: 'a', name: 'Acme', project: 'acme.ru', token: 't' }])
  assert.deepEqual(normalizeAccounts(undefined), [])
  assert.equal(normalizeAccounts([{ id: 'x' }])[0].name, 'x')
})

test('resolveAccount finds by id, exact name, and a unique substring', () => {
  const accounts = normalizeAccounts([
    { id: 'one', name: 'Acme', token: 'a' },
    { id: 'two', name: 'Acme North', token: 'b' },
    { id: 'three', name: 'Beta', token: 'c' },
  ])
  assert.equal(resolveAccount(accounts, 'ONE').account.id, 'one')
  assert.equal(resolveAccount(accounts, 'Beta').account.id, 'three')
  assert.equal(resolveAccount(accounts, 'Acme').account.id, 'one')
  assert.equal(resolveAccount(accounts, 'North').account.id, 'two')
  assert.match(resolveAccount(accounts, 'nope').error, /не найдена/)
  assert.match(resolveAccount(accounts, '   ').error, /Укажите/)
  const ambiguous = normalizeAccounts([
    { id: 'a', name: 'Acme' },
    { id: 'b', name: 'Acme' },
  ])
  assert.match(resolveAccount(ambiguous, 'Acme').error, /неоднозначно/)
})

test('authHeaderValue keeps an explicit scheme and defaults to Bearer', () => {
  assert.equal(authHeaderValue('abc'), 'Bearer abc')
  assert.equal(authHeaderValue('bearer abc'), 'bearer abc')
  assert.equal(authHeaderValue('  '), '')
})

test('buildMcpConfig uses the slash form of the endpoint and keeps the public URL', () => {
  const config = buildMcpConfig({ token: 'key' })
  assert.equal(TILDA_MCP_URL, 'https://tilda.ru/api/mcp')
  assert.equal(config.url, 'https://tilda.ru/api/mcp/')
  assert.equal(config.serverName, 'tilda')
  assert.equal(config.transport, 'streamable-http')
  assert.equal(config.headers.Authorization, 'Bearer key')
  assert.equal(config.toolCallTimeoutMs, 120000)
})

test('accountSignature changes when the key or id changes, not when the name does', () => {
  assert.notEqual(accountSignature({ id: 'a', token: 'one' }), accountSignature({ id: 'a', token: 'two' }))
  assert.notEqual(accountSignature({ id: 'a', token: 'x' }), accountSignature({ id: 'b', token: 'x' }))
  assert.equal(accountSignature({ id: 'a', token: 'x' }), accountSignature({ id: 'a', token: 'x' }))
})

test('parseTildaCommand handles list, status, help, use, aliases and errors', () => {
  assert.equal(parseTildaCommand('').kind, 'list')
  assert.equal(parseTildaCommand('ls').kind, 'list')
  assert.equal(parseTildaCommand('status').kind, 'status')
  assert.equal(parseTildaCommand('help').kind, 'help')
  assert.deepEqual(parseTildaCommand('use Acme'), { kind: 'use', query: 'Acme' })
  assert.deepEqual(parseTildaCommand('switch Acme Corp'), { kind: 'use', query: 'Acme Corp' })
  assert.equal(parseTildaCommand('use').kind, 'error')
  assert.equal(parseTildaCommand('wat').kind, 'error')
})

test('safeErrorMessage strips URL query strings and credentials', () => {
  const result = safeErrorMessage(new Error('failed https://tilda.ru/api/mcp/?key=secret&x=1 here'))
  assert.equal(result, 'failed https://tilda.ru/api/mcp/ here')
  assert.equal(cleanText('  x  '), 'x')
})
