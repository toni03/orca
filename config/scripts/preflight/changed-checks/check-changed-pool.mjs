import { availableParallelism } from 'node:os'
import process from 'node:process'

function positiveIntegerEnv(name) {
  const value = Number(process.env[name])
  return Number.isInteger(value) && value > 0 ? value : null
}

export function poolLimits(options) {
  return {
    concurrency:
      positiveIntegerEnv('ORCA_CHECK_CHANGED_CONCURRENCY') ??
      Math.max(3, Math.floor(availableParallelism() / 3)),
    // Why: typecheck, tsgolint and the test pool each take several GB; overlapping them OOMs smaller hosts.
    heavyLimit:
      positiveIntegerEnv('ORCA_CHECK_CHANGED_HEAVY_CONCURRENCY') ??
      (options.maxWorkers ? 1 : Infinity)
  }
}

// Heavy tasks (multi-GB compilers/test pools) share `heavyLimit` slots; light ones fill the rest.
export async function runPool(tasks, concurrency, run, heavyLimit = Infinity) {
  const results = []
  const pending = [...tasks]
  const wakers = []
  let heavyRunning = 0
  const take = () => {
    const index = pending.findIndex((task) => !task.heavy || heavyRunning < heavyLimit)
    return index === -1 ? null : pending.splice(index, 1)[0]
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
      while (pending.length > 0) {
        const task = take()
        if (!task) {
          await new Promise((resolve) => wakers.push(resolve))
          continue
        }
        if (task.heavy) {
          heavyRunning += 1
        }
        try {
          results.push(await run(task))
        } finally {
          if (task.heavy) {
            heavyRunning -= 1
            wakers.splice(0).forEach((wake) => wake())
          }
        }
      }
    })
  )
  return results
}
