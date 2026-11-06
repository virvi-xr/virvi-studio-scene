// Regenerates docs/layout/positions.json from src/scene/positions.ts (run: npm run layout:json, Node 22.6+).
import { writeFileSync } from 'node:fs'
import { LAYOUT } from '../src/scene/positions.ts'

writeFileSync(new URL('../docs/layout/positions.json', import.meta.url), JSON.stringify(LAYOUT, null, 2) + '\n')
