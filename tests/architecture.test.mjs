import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { relative } from 'node:path'
import test from 'node:test'
import ts from 'typescript'

// 与应用共用路径别名和模块解析规则。类型导入和按需 import() 不参与静态加载。
const root = process.cwd()
const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile).config
const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root)
const cache = ts.createModuleResolutionCache(root, (file) => file, options)
const localPath = (file) => relative(root, file).replaceAll('\\', '/')

function runtimeDependency(stmt) {
  if (!ts.isImportDeclaration(stmt) && !ts.isExportDeclaration(stmt)) return
  const clause = ts.isImportDeclaration(stmt) ? stmt.importClause : stmt
  if (clause?.isTypeOnly) return
  const bindings = ts.isImportDeclaration(stmt) ? clause?.namedBindings : stmt.exportClause
  if (!clause?.name && bindings?.elements?.length && bindings.elements.every((item) => item.isTypeOnly)) return
  return stmt.moduleSpecifier?.text
}

const graph = new Map()
for (const dir of ['server', 'src', 'app']) {
  for (const path of ts.sys.readDirectory(`${root}/${dir}`, ['.ts', '.tsx'], ['**/*.d.ts'])) {
    const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)
    const edges = []
    for (const stmt of file.statements) {
      const id = runtimeDependency(stmt)
      if (!id || !(id.startsWith('.') || id.startsWith('@/') || id.startsWith('@server/'))) continue
      const mod = ts.resolveModuleName(id, path, options, ts.sys, cache).resolvedModule
      if (mod) edges.push(localPath(mod.resolvedFileName))
    }
    graph.set(localPath(path), edges)
  }
}

test('前端不引入服务端实现，服务端不经共享工具引入浏览器模块', () => {
  const visited = new Set()
  function checkServer(file, path) {
    if (visited.has(file)) return
    visited.add(file)
    assert.doesNotMatch(file, /^src\/(api|components|context|hooks)\//, [...path, file].join(' → '))
    for (const dep of graph.get(file) ?? []) checkServer(dep, [...path, file])
  }
  for (const [file, deps] of graph) {
    if (file.startsWith('server/')) checkServer(file, [])
    if (file.startsWith('src/')) {
      for (const dep of deps) assert.ok(!dep.startsWith('server/'), `${file} → ${dep}`)
    }
  }
})

test('静态运行时依赖无环', () => {
  const done = new Set()
  const pending = new Set()
  function visit(file) {
    if (done.has(file)) return
    if (pending.has(file)) {
      const path = [...pending]
      assert.fail([...path.slice(path.indexOf(file)), file].join(' → '))
    }
    pending.add(file)
    for (const dep of graph.get(file) ?? []) visit(dep)
    pending.delete(file)
    done.add(file)
  }
  for (const file of graph.keys()) visit(file)
})
