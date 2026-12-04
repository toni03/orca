import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { darkBuildDefinesWithFold } from './layout-owner-switch-fold'

const requireFromRoot = createRequire(resolve('package.json'))

// Dark-build switches plus the release repository the updater reads (forks set it).
export const BUILD_DEFINES: Record<string, string> = {
  ...darkBuildDefinesWithFold(),
  ...requireFromRoot('./config/release-distribution.cjs').resolveReleaseDistributionDefines()
}
