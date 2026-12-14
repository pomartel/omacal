// Load the QML libraries with their own scopes, using Node's native arrays
// and dates so the model tests can compare results with deepStrictEqual.
const fs = require('node:fs')
const path = require('node:path')
const cache = new Map()

function load(filename) {
  if (cache.has(filename)) return cache.get(filename)
  const imports = {}
  const code = fs.readFileSync(filename, 'utf8').replace(/^\.pragma library$/m, '').replace(
    /^\.import "(.+)" as (\w+)$/gm, (_, file, name) => {
      imports[name] = load(path.resolve(path.dirname(filename), file))
      return ''
    })
  const names = Array.from(code.matchAll(/^(?:var|function) (\w+)/gm), match => match[1])
  const evaluate = new Function(...Object.keys(imports), 'module',
    code + '\nreturn module.exports || {' + names.join(',') + '}\n//# sourceURL=' + filename)
  const result = evaluate(...Object.values(imports), {})
  cache.set(filename, result)
  return result
}

module.exports = load(path.resolve(__dirname, '../Calendar.js'))
