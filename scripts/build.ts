import { copyFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { assets } from '../src/assets.ts'

// The Node function cannot trace dynamic filesystem paths. Serve the exact
// same allowlisted assets via Vercel's public directory instead.
for (const [url, [file]] of assets) {
  const output = 'public' + url
  await mkdir(dirname(output), { recursive: true })
  await copyFile(file, output)
}
