import { connect, migrate, seedDemo } from '../src/db.ts'
import { indexBatch, pending } from '../src/embeddings.ts'

async function main() {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) {
    console.error('Set DATABASE_URL in .env for persistent storage. The local demo needs no setup.')
    process.exitCode = 1
    return
  }
  const db = connect(url)
  try {
    switch (process.argv[2]) {
      case 'migrate':
        await migrate(db)
        console.log('Journal database is up to date.')
        break
      case 'demo':
        await seedDemo(db)
        console.log('Added four fictional projects to the empty journal.')
        break
      case 'index': {
        const rows = await pending(db)
        console.log('Next batch:', rows.map(row => row.slug))
        if (!rows.length) return
        if (process.argv[3] !== '--apply') {
          console.log('Preview only. Pass --apply to send published summaries and metadata to OpenAI.')
          return
        }
        if (!process.env.OPENAI_API_KEY?.trim()) {
          console.error('Set OPENAI_API_KEY in .env to index these projects.')
          process.exitCode = 1
          return
        }
        await indexBatch(db, rows, process.env.OPENAI_API_KEY.trim())
        console.log('Batch complete. Preview again to check for remaining projects.')
        break
      }
      default:
        throw new Error('Unknown command')
    }
  } finally {
    await db.close()
  }
}

main().catch(error => {
  // Avoid printing provider response bodies, connection strings or credentials.
  if (error instanceof Error && /^(Embedding request failed with status \d+|Demo requires an empty journal\.)$/.test(error.message)) {
    console.error(error.message)
  } else {
    const code = typeof error?.code === 'string' && /^\w+$/.test(error.code) ? error.code : 'unknown'
    console.error(`Command failed (${code}). Check the database connection, permissions, and migration status.`)
  }
  process.exitCode = 1
})
