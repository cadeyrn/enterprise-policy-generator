import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const lintCommands = [
  'lint:html',
  'lint:css',
  'lint:js',
  'lint:locales',
  'lint:policies-schema',
  'lint:policies',
  'lint:web-ext'
]

export const getFailureDetails = result => {
  const details = []

  if (result.status !== null) {
    details.push(`exit code ${result.status}`)
  }

  if (result.signal) {
    details.push(`signal ${result.signal}`)
  }

  if (result.error) {
    details.push(`error ${result.error.message}`)
  }

  return details.join(', ')
}

export const getNpmSpawnConfig = (
  command,
  {
    execPath = process.execPath,
    env = process.env,
    platform = process.platform
  } = {}
) => {
  const npmExecPath = env.npm_execpath

  if (typeof npmExecPath === 'string' && /\.(?:[cm]?js)$/i.test(npmExecPath)) {
    return {
      command: execPath,
      args: [npmExecPath, 'run', command],
      options: {
        env: {
          ...env
        },
        shell: false,
        stdio: 'inherit'
      }
    }
  }

  return {
    command: 'npm',
    args: ['run', command],
    options: {
      env: {
        ...env
      },
      shell: platform === 'win32',
      stdio: 'inherit'
    }
  }
}

export const runLint = ({
  commands = lintCommands,
  spawn = spawnSync,
  execPath = process.execPath,
  env = process.env,
  platform = process.platform
} = {}) => {
  const failedCommands = []

  for (const command of commands) {
    const spawnConfig = getNpmSpawnConfig(command, { execPath, env, platform })
    const result = spawn(spawnConfig.command, spawnConfig.args, spawnConfig.options)

    if (result.status !== 0 || result.signal || result.error) {
      failedCommands.push(`${command} (${getFailureDetails(result)})`)
    }
  }

  return failedCommands
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectExecution) {
  const failedCommands = runLint()

  if (failedCommands.length > 0) {
    console.error(`\nLint failed: ${failedCommands.join(', ')}`)
    process.exitCode = 1
  }
}
