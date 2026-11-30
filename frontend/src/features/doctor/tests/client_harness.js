// Load the same TypeScript client Vite serves, using Node's built-in Response for HTTP fixtures.
const fs = require('node:fs/promises');
const path = require('node:path');

async function loadClient() {
  const { transformWithEsbuild } = await import('vite');
  const file = path.resolve(__dirname, '../../../shared/api/client.ts');
  const { code } = await transformWithEsbuild(await fs.readFile(file, 'utf8'), file, { format: 'esm' });
  const { SharedApiClient } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  return new SharedApiClient();
}

module.exports = { loadClient };
