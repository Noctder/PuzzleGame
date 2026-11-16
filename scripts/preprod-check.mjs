/**
 * Smoke automático antes de producción (build + lint + lógica).
 * Uso: npm run preprod:check
 */
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function run(label, command) {
  console.log(`→ ${label}…`)
  const r = spawnSync(command, {
    cwd: root,
    encoding: 'utf8',
    shell: true,
    stdio: 'inherit',
  })
  if (r.status !== 0) process.exit(r.status ?? 1)
}

run('build (tsc + vite)', 'npm run build')
run('lint', 'npm run lint')
run('lógica puzzle', 'npx tsx scripts/smoke-puzzle.ts')
run('lógica empaquetados', 'npx tsx scripts/smoke-empaquetados.ts')

console.log('\n✓ preprod-check OK — sigue el smoke manual con perfiles A/B (docs/QA_PREPROD.md)')
