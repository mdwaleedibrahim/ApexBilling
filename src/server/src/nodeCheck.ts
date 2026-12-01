// Imported first by index.ts: ES module imports run in order, so this executes before node:sqlite is loaded.
// node:sqlite (built in) needs Node.js 22.5+. Fail early with a clear message instead of a cryptic import error.
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 5)) {
  console.error(`\n  ApexBill needs Node.js 22.5 or newer (found ${process.versions.node}).\n  Install it from https://nodejs.org and start ApexBill again.\n`)
  process.exit(1)
}
export {}
