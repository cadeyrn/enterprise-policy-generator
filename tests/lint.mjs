import assert from 'node:assert/strict'
import test from 'node:test'

import { getFailureDetails, getNpmSpawnConfig, runLint } from '../lint.mjs'

test('uses node + npm_execpath with shell: false on Windows when invoked via npm', () => {
  const config = getNpmSpawnConfig('lint:js', {
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    env: {
      npm_execpath: 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js'
    },
    platform: 'win32'
  })

  assert.equal(config.command, 'C:\\Program Files\\nodejs\\node.exe')
  assert.deepEqual(config.args, [
    'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js',
    'run',
    'lint:js'
  ])
  assert.equal(config.options.shell, false)
})

test('enables shell: true on Windows when invoked directly without npm_execpath', () => {
  const config = getNpmSpawnConfig('lint:js', {
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    env: {},
    platform: 'win32'
  })

  assert.equal(config.command, 'npm')
  assert.deepEqual(config.args, ['run', 'lint:js'])
  assert.equal(config.options.shell, true)
})

test('keeps shell: false on POSIX when invoked directly without npm_execpath', () => {
  const config = getNpmSpawnConfig('lint:html', {
    execPath: '/usr/bin/node',
    env: {},
    platform: 'linux'
  })

  assert.equal(config.command, 'npm')
  assert.deepEqual(config.args, ['run', 'lint:html'])
  assert.equal(config.options.shell, false)
})

test('runLint aggregates failures with exit code, signal, and error details', () => {
  const calls = []
  const failed = runLint({
    commands: ['lint:html', 'lint:js', 'lint:css'],
    env: {},
    platform: 'win32',
    spawn: (command, args, options) => {
      calls.push({ command, args, shell: options.shell })

      if (args[1] === 'lint:js') {
        return { status: 1, signal: null, error: undefined }
      }

      if (args[1] === 'lint:css') {
        return { status: null, signal: null, error: new Error('spawn npm ENOENT') }
      }

      return { status: 0, signal: null, error: undefined }
    }
  })

  assert.equal(calls.length, 3)
  assert.ok(calls.every(call => call.shell === true))
  assert.deepEqual(failed, [
    'lint:js (exit code 1)',
    'lint:css (error spawn npm ENOENT)'
  ])
  assert.equal(getFailureDetails({ status: 0, signal: 'SIGTERM', error: undefined }), 'exit code 0, signal SIGTERM')
})
