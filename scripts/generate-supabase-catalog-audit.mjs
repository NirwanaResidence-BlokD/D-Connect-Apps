import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const IDENTIFIER_SOURCE = '(?:"(?:[^"]|"")+"|[A-Za-z_][A-Za-z0-9_$]*)'
const QUALIFIED_SOURCE = `(${IDENTIFIER_SOURCE})(?:\\s*\\.\\s*(${IDENTIFIER_SOURCE}))?`

function normalizeIdentifier(identifier) {
  const trimmed = identifier.trim()
  if (trimmed.startsWith('"')) return trimmed.slice(1, -1).replace(/""/g, '"')
  return trimmed.toLowerCase()
}

function qualifiedName(first, second, defaultSchema = 'public') {
  return second
    ? { schema: normalizeIdentifier(first), name: normalizeIdentifier(second) }
    : { schema: defaultSchema, name: normalizeIdentifier(first) }
}

function relationKey(schema, name) {
  return `${schema}.${name}`
}

function childKey(schema, relation, name) {
  return `${schema}.${relation}.${name}`
}

function functionKey(schema, name, argumentTypes) {
  return `${schema}.${name}(${argumentTypes})`
}

function sortedValues(mapOrSet, selector = (value) => value) {
  return [...mapOrSet.values()].sort((left, right) => selector(left).localeCompare(selector(right)))
}

function dollarTagAt(sql, index) {
  const match = sql.slice(index).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/)
  return match?.[0] ?? null
}

/** Split SQL only at top-level semicolons and remove comments outside literals. */
export function splitSqlStatements(sql) {
  const statements = []
  let current = ''
  let state = 'normal'
  let dollarTag = ''
  let blockCommentDepth = 0

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index]
    const next = sql[index + 1]

    if (state === 'line-comment') {
      if (character === '\n') {
        current += '\n'
        state = 'normal'
      }
      continue
    }

    if (state === 'block-comment') {
      if (character === '/' && next === '*') {
        blockCommentDepth += 1
        index += 1
      } else if (character === '*' && next === '/') {
        blockCommentDepth -= 1
        index += 1
        if (blockCommentDepth === 0) state = 'normal'
      } else if (character === '\n') {
        current += '\n'
      }
      continue
    }

    if (state === 'single-quote') {
      current += character
      if (character === "'" && next === "'") {
        current += next
        index += 1
      } else if (character === "'") {
        state = 'normal'
      }
      continue
    }

    if (state === 'double-quote') {
      current += character
      if (character === '"' && next === '"') {
        current += next
        index += 1
      } else if (character === '"') {
        state = 'normal'
      }
      continue
    }

    if (state === 'dollar-quote') {
      if (sql.startsWith(dollarTag, index)) {
        current += dollarTag
        index += dollarTag.length - 1
        state = 'normal'
      } else {
        current += character
      }
      continue
    }

    if (character === '-' && next === '-') {
      state = 'line-comment'
      index += 1
      continue
    }
    if (character === '/' && next === '*') {
      state = 'block-comment'
      blockCommentDepth = 1
      index += 1
      continue
    }
    if (character === "'") {
      current += character
      state = 'single-quote'
      continue
    }
    if (character === '"') {
      current += character
      state = 'double-quote'
      continue
    }
    if (character === '$') {
      const tag = dollarTagAt(sql, index)
      if (tag) {
        current += tag
        dollarTag = tag
        state = 'dollar-quote'
        index += tag.length - 1
        continue
      }
    }
    if (character === ';') {
      const statement = current.trim()
      if (statement) statements.push(statement)
      current = ''
      continue
    }

    current += character
  }

  const statement = current.trim()
  if (statement) statements.push(statement)
  return statements
}

function splitTopLevel(value, delimiter = ',') {
  const parts = []
  let current = ''
  let state = 'normal'
  let dollarTag = ''
  let parentheses = 0
  let brackets = 0

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]
    const next = value[index + 1]

    if (state === 'single-quote') {
      current += character
      if (character === "'" && next === "'") {
        current += next
        index += 1
      } else if (character === "'") {
        state = 'normal'
      }
      continue
    }
    if (state === 'double-quote') {
      current += character
      if (character === '"' && next === '"') {
        current += next
        index += 1
      } else if (character === '"') {
        state = 'normal'
      }
      continue
    }
    if (state === 'dollar-quote') {
      if (value.startsWith(dollarTag, index)) {
        current += dollarTag
        index += dollarTag.length - 1
        state = 'normal'
      } else {
        current += character
      }
      continue
    }

    if (character === "'") state = 'single-quote'
    else if (character === '"') state = 'double-quote'
    else if (character === '$') {
      const tag = dollarTagAt(value, index)
      if (tag) {
        current += tag
        dollarTag = tag
        state = 'dollar-quote'
        index += tag.length - 1
        continue
      }
    } else if (character === '(') parentheses += 1
    else if (character === ')') parentheses -= 1
    else if (character === '[') brackets += 1
    else if (character === ']') brackets -= 1

    if (character === delimiter && parentheses === 0 && brackets === 0 && state === 'normal') {
      parts.push(current.trim())
      current = ''
    } else {
      current += character
    }
  }

  if (current.trim()) parts.push(current.trim())
  return parts
}

function matchingParenthesis(value, openingIndex) {
  let depth = 0
  let state = 'normal'

  for (let index = openingIndex; index < value.length; index += 1) {
    const character = value[index]
    const next = value[index + 1]

    if (state === 'single-quote') {
      if (character === "'" && next === "'") index += 1
      else if (character === "'") state = 'normal'
      continue
    }
    if (state === 'double-quote') {
      if (character === '"' && next === '"') index += 1
      else if (character === '"') state = 'normal'
      continue
    }
    if (character === "'") {
      state = 'single-quote'
      continue
    }
    if (character === '"') {
      state = 'double-quote'
      continue
    }
    if (character === '(') depth += 1
    if (character === ')') {
      depth -= 1
      if (depth === 0) return index
    }
  }

  return -1
}

function sqlStringValues(value) {
  return [...value.matchAll(/'((?:''|[^'])*)'/g)].map((match) => match[1].replace(/''/g, "'"))
}

function normalizeType(type) {
  return type.trim().replace(/\s+/g, ' ').toLowerCase()
}

function removeDefaultClause(argument) {
  let state = 'normal'
  let parentheses = 0
  let brackets = 0

  for (let index = 0; index < argument.length; index += 1) {
    const character = argument[index]
    const next = argument[index + 1]

    if (state === 'single-quote') {
      if (character === "'" && next === "'") index += 1
      else if (character === "'") state = 'normal'
      continue
    }
    if (state === 'double-quote') {
      if (character === '"' && next === '"') index += 1
      else if (character === '"') state = 'normal'
      continue
    }
    if (character === "'") {
      state = 'single-quote'
      continue
    }
    if (character === '"') {
      state = 'double-quote'
      continue
    }
    if (character === '(') parentheses += 1
    else if (character === ')') parentheses -= 1
    else if (character === '[') brackets += 1
    else if (character === ']') brackets -= 1

    if (parentheses === 0 && brackets === 0) {
      const remaining = argument.slice(index)
      const defaultMatch = remaining.match(/^\s+default\s+/i)
      if (defaultMatch) return argument.slice(0, index).trim()
      if (character === '=') return argument.slice(0, index).trim()
    }
  }

  return argument.trim()
}

function functionArgumentTypes(argumentsText, parametersAreNamed) {
  if (!argumentsText.trim()) return ''

  return splitTopLevel(argumentsText)
    .map(removeDefaultClause)
    .map((argument) => {
      const modeMatch = argument.match(/^(inout|in|out|variadic)\s+/i)
      const mode = modeMatch?.[1].toLowerCase() ?? 'in'
      let remainder = modeMatch ? argument.slice(modeMatch[0].length).trim() : argument.trim()
      if (mode === 'out') return null

      if (parametersAreNamed) {
        const nameMatch = remainder.match(new RegExp(`^${IDENTIFIER_SOURCE}\\s+`))
        if (nameMatch) remainder = remainder.slice(nameMatch[0].length).trim()
      }
      return normalizeType(remainder)
    })
    .filter(Boolean)
    .join(',')
}

function createEmptyCatalog() {
  return {
    migrationFiles: [],
    tables: new Map(),
    views: new Map(),
    functions: new Map(),
    triggers: new Map(),
    policies: new Map(),
    indexes: new Map(),
    constraints: new Map(),
    forceRls: new Map(),
    extensions: new Map(),
    buckets: new Map(),
    publications: new Map(),
  }
}

function addConstraint(catalog, relation, constraintName) {
  const item = { ...relation, relation: relation.name, name: normalizeIdentifier(constraintName) }
  catalog.constraints.set(childKey(item.schema, item.relation, item.name), item)
}

function processTableDefinition(catalog, relation, body, replaceColumns) {
  const key = relationKey(relation.schema, relation.name)
  const table = replaceColumns || !catalog.tables.has(key)
    ? { ...relation, columns: new Set() }
    : catalog.tables.get(key)

  for (const item of splitTopLevel(body)) {
    for (const match of item.matchAll(new RegExp(`\\bconstraint\\s+(${IDENTIFIER_SOURCE})`, 'gi'))) {
      addConstraint(catalog, relation, match[1])
    }

    const firstToken = item.match(new RegExp(`^(${IDENTIFIER_SOURCE})(?:\\s|$)`, 'i'))?.[1]
    if (!firstToken) continue
    const keyword = normalizeIdentifier(firstToken)
    if (!['constraint', 'primary', 'unique', 'foreign', 'check', 'exclude', 'like'].includes(keyword)) {
      table.columns.add(keyword)
    }
  }

  catalog.tables.set(key, table)
  catalog.views.delete(key)
}

function processAlterTableBody(catalog, relation, body) {
  const key = relationKey(relation.schema, relation.name)
  const table = catalog.tables.get(key) ?? { ...relation, columns: new Set() }

  for (const action of splitTopLevel(body)) {
    let match = action.match(new RegExp(`^add\\s+(?:column\\s+)?(?:if\\s+not\\s+exists\\s+)?(${IDENTIFIER_SOURCE})(?:\\s|$)`, 'i'))
    if (match && normalizeIdentifier(match[1]) !== 'constraint') {
      table.columns.add(normalizeIdentifier(match[1]))
      continue
    }

    match = action.match(new RegExp(`^drop\\s+column\\s+(?:if\\s+exists\\s+)?(${IDENTIFIER_SOURCE})`, 'i'))
    if (match) {
      table.columns.delete(normalizeIdentifier(match[1]))
      continue
    }

    match = action.match(new RegExp(`^rename\\s+column\\s+(${IDENTIFIER_SOURCE})\\s+to\\s+(${IDENTIFIER_SOURCE})`, 'i'))
    if (match) {
      table.columns.delete(normalizeIdentifier(match[1]))
      table.columns.add(normalizeIdentifier(match[2]))
      continue
    }

    match = action.match(new RegExp(`^add\\s+constraint\\s+(${IDENTIFIER_SOURCE})`, 'i'))
    if (match) {
      addConstraint(catalog, relation, match[1])
      continue
    }

    match = action.match(new RegExp(`^drop\\s+constraint\\s+(?:if\\s+exists\\s+)?(${IDENTIFIER_SOURCE})`, 'i'))
    if (match) {
      catalog.constraints.delete(childKey(relation.schema, relation.name, normalizeIdentifier(match[1])))
      continue
    }

    match = action.match(new RegExp(`^rename\\s+constraint\\s+(${IDENTIFIER_SOURCE})\\s+to\\s+(${IDENTIFIER_SOURCE})`, 'i'))
    if (match) {
      catalog.constraints.delete(childKey(relation.schema, relation.name, normalizeIdentifier(match[1])))
      addConstraint(catalog, relation, match[2])
      continue
    }

    if (/^force\s+row\s+level\s+security/i.test(action)) {
      catalog.forceRls.set(key, relation)
    } else if (/^no\s+force\s+row\s+level\s+security/i.test(action)) {
      catalog.forceRls.delete(key)
    }
  }

  catalog.tables.set(key, table)
}

function processAlterTable(catalog, statement) {
  const match = statement.match(new RegExp(`^alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${QUALIFIED_SOURCE}\\s+([\\s\\S]+)$`, 'i'))
  if (!match) return false
  const relation = qualifiedName(match[1], match[2])
  processAlterTableBody(catalog, relation, match[3])
  return true
}

function processCreateFunction(catalog, statement) {
  const match = statement.match(new RegExp(`^create\\s+(?:or\\s+replace\\s+)?function\\s+${QUALIFIED_SOURCE}\\s*\\(`, 'i'))
  if (!match) return false
  const relation = qualifiedName(match[1], match[2])
  const openingIndex = statement.indexOf('(', match.index + match[0].length - 1)
  const closingIndex = matchingParenthesis(statement, openingIndex)
  if (closingIndex < 0) return false
  const argumentTypes = functionArgumentTypes(statement.slice(openingIndex + 1, closingIndex), true)
  const item = { ...relation, argumentTypes }
  catalog.functions.set(functionKey(item.schema, item.name, argumentTypes), item)
  return true
}

function processDropFunction(catalog, statement) {
  const prefix = statement.match(/^drop\s+function\s+(?:if\s+exists\s+)?/i)
  if (!prefix) return false
  const definitions = statement.slice(prefix[0].length).replace(/\s+(?:cascade|restrict)\s*$/i, '')

  for (const definition of splitTopLevel(definitions)) {
    const match = definition.match(new RegExp(`^${QUALIFIED_SOURCE}\\s*\\(`, 'i'))
    if (!match) continue
    const relation = qualifiedName(match[1], match[2])
    const openingIndex = definition.indexOf('(', match[0].length - 1)
    const closingIndex = matchingParenthesis(definition, openingIndex)
    if (closingIndex < 0) continue
    const argumentTypes = functionArgumentTypes(definition.slice(openingIndex + 1, closingIndex), false)
    catalog.functions.delete(functionKey(relation.schema, relation.name, argumentTypes))
  }
  return true
}

function processStaticTrigger(catalog, statement) {
  let match = statement.match(new RegExp(`^create\\s+(?:or\\s+replace\\s+)?(?:constraint\\s+)?trigger\\s+(${IDENTIFIER_SOURCE})[\\s\\S]*?\\s+on\\s+(?:only\\s+)?${QUALIFIED_SOURCE}(?:\\s|$)`, 'i'))
  if (match) {
    const relation = qualifiedName(match[2], match[3])
    const name = normalizeIdentifier(match[1])
    catalog.triggers.set(childKey(relation.schema, relation.name, name), {
      schema: relation.schema,
      relation: relation.name,
      name,
    })
    return true
  }

  match = statement.match(new RegExp(`^drop\\s+trigger\\s+(?:if\\s+exists\\s+)?(${IDENTIFIER_SOURCE})\\s+on\\s+(?:only\\s+)?${QUALIFIED_SOURCE}`, 'i'))
  if (!match) return false
  const relation = qualifiedName(match[2], match[3])
  catalog.triggers.delete(childKey(relation.schema, relation.name, normalizeIdentifier(match[1])))
  return true
}

function processPolicy(catalog, statement) {
  let match = statement.match(new RegExp(`^create\\s+policy\\s+(${IDENTIFIER_SOURCE})\\s+on\\s+${QUALIFIED_SOURCE}`, 'i'))
  if (match) {
    const relation = qualifiedName(match[2], match[3])
    const name = normalizeIdentifier(match[1])
    catalog.policies.set(childKey(relation.schema, relation.name, name), {
      schema: relation.schema,
      relation: relation.name,
      name,
    })
    return true
  }

  match = statement.match(new RegExp(`^drop\\s+policy\\s+(?:if\\s+exists\\s+)?(${IDENTIFIER_SOURCE})\\s+on\\s+${QUALIFIED_SOURCE}`, 'i'))
  if (!match) return false
  const relation = qualifiedName(match[2], match[3])
  catalog.policies.delete(childKey(relation.schema, relation.name, normalizeIdentifier(match[1])))
  return true
}

function processIndex(catalog, statement) {
  let match = statement.match(new RegExp(`^create\\s+(?:unique\\s+)?index\\s+(?:concurrently\\s+)?(?:if\\s+not\\s+exists\\s+)?${QUALIFIED_SOURCE}\\s+on\\s+(?:only\\s+)?${QUALIFIED_SOURCE}`, 'i'))
  if (match) {
    const table = qualifiedName(match[3], match[4])
    const index = qualifiedName(match[1], match[2], table.schema)
    catalog.indexes.set(relationKey(index.schema, index.name), {
      schema: index.schema,
      name: index.name,
      relationSchema: table.schema,
      relation: table.name,
    })
    return true
  }

  const prefix = statement.match(/^drop\s+index\s+(?:concurrently\s+)?(?:if\s+exists\s+)?/i)
  if (!prefix) return false
  const definitions = statement.slice(prefix[0].length).replace(/\s+(?:cascade|restrict)\s*$/i, '')
  for (const definition of splitTopLevel(definitions)) {
    const indexMatch = definition.match(new RegExp(`^${QUALIFIED_SOURCE}`, 'i'))
    if (!indexMatch) continue
    const index = qualifiedName(indexMatch[1], indexMatch[2])
    catalog.indexes.delete(relationKey(index.schema, index.name))
  }
  return true
}

function processExtension(catalog, statement) {
  let match = statement.match(new RegExp(`^create\\s+extension\\s+(?:if\\s+not\\s+exists\\s+)?(${IDENTIFIER_SOURCE})(?:[\\s\\S]*?\\s+with\\s+schema\\s+(${IDENTIFIER_SOURCE}))?`, 'i'))
  if (match) {
    const name = normalizeIdentifier(match[1])
    const schema = match[2] ? normalizeIdentifier(match[2]) : 'public'
    catalog.extensions.set(name, { name, schema })
    return true
  }

  match = statement.match(new RegExp(`^drop\\s+extension\\s+(?:if\\s+exists\\s+)?(${IDENTIFIER_SOURCE})`, 'i'))
  if (!match) return false
  catalog.extensions.delete(normalizeIdentifier(match[1]))
  return true
}

function processBucketInsert(catalog, statement) {
  if (!/^insert\s+into\s+storage\.buckets\b/i.test(statement)) return false
  const valuesMatch = statement.match(/\bvalues\b([\s\S]*?)(?:\bon\s+conflict\b|$)/i)
  if (!valuesMatch) return true

  for (const tuple of splitTopLevel(valuesMatch[1])) {
    const trimmed = tuple.trim()
    if (!trimmed.startsWith('(')) continue
    const closingIndex = matchingParenthesis(trimmed, 0)
    if (closingIndex < 0) continue
    const fields = splitTopLevel(trimmed.slice(1, closingIndex))
    const id = sqlStringValues(fields[0] ?? '')[0]
    if (!id) continue
    const name = sqlStringValues(fields[1] ?? '')[0] ?? id
    const isPublic = /\btrue\b/i.test(fields[2] ?? '')
    catalog.buckets.set(id, { id, name, isPublic })
  }
  return true
}

function dynamicTableGroups(statement) {
  const groups = []

  for (const match of statement.matchAll(/foreach\s+[A-Za-z_][A-Za-z0-9_]*\s+in\s+array\s+array\s*\[([\s\S]*?)\]\s+loop([\s\S]*?)end\s+loop/gi)) {
    groups.push({ tables: sqlStringValues(match[1]), body: match[2] })
  }

  for (const match of statement.matchAll(/for\s+[A-Za-z_][A-Za-z0-9_]*\s+in\s+select\s+\*\s+from\s+\(values([\s\S]*?)\)\s+as\s+[A-Za-z_][A-Za-z0-9_]*\s*\(\s*table_name\b[\s\S]*?\)\s*loop([\s\S]*?)end\s+loop/gi)) {
    const tables = [...match[1].matchAll(/\(\s*'((?:''|[^'])+)'/g)]
      .map((tuple) => tuple[1].replace(/''/g, "'"))
    groups.push({ tables, body: match[2] })
  }

  return groups
}

function processDoBlock(catalog, statement) {
  if (!/^do\s+\$/i.test(statement)) return false

  for (const match of statement.matchAll(new RegExp(`alter\\s+table\\s+(?:only\\s+)?${QUALIFIED_SOURCE}\\s+([\\s\\S]*?);`, 'gi'))) {
    const relation = qualifiedName(match[1], match[2])
    processAlterTableBody(catalog, relation, match[3])
  }

  for (const group of dynamicTableGroups(statement)) {
    if (/force\s+row\s+level\s+security/i.test(group.body)) {
      for (const tableName of group.tables) {
        const relation = { schema: 'public', name: normalizeIdentifier(tableName) }
        catalog.forceRls.set(relationKey(relation.schema, relation.name), relation)
      }
    }

    const triggerNames = [...group.body.matchAll(/'create\s+trigger\s+%I[^']*public\.%I[^']*'\s*,\s*'((?:''|[^'])+)'/gi)]
      .map((match) => match[1].replace(/''/g, "'"))
    for (const tableName of group.tables) {
      for (const triggerName of triggerNames) {
        const relation = normalizeIdentifier(tableName)
        const name = normalizeIdentifier(triggerName)
        catalog.triggers.set(childKey('public', relation, name), {
          schema: 'public',
          relation,
          name,
        })
      }
    }
  }

  for (const match of statement.matchAll(new RegExp(`alter\\s+publication\\s+(${IDENTIFIER_SOURCE})\\s+add\\s+table\\s+${QUALIFIED_SOURCE}`, 'gi'))) {
    const publication = normalizeIdentifier(match[1])
    const relation = qualifiedName(match[2], match[3])
    catalog.publications.set(`${publication}:${relationKey(relation.schema, relation.name)}`, {
      publication,
      ...relation,
    })
  }

  return true
}

function processStatement(catalog, statement) {
  if (processDoBlock(catalog, statement)) return

  let match = statement.match(new RegExp(`^create\\s+(?:unlogged\\s+)?table\\s+(if\\s+not\\s+exists\\s+)?${QUALIFIED_SOURCE}\\s*\\(`, 'i'))
  if (match) {
    const relation = qualifiedName(match[2], match[3])
    const openingIndex = statement.indexOf('(', match[0].length - 1)
    const closingIndex = matchingParenthesis(statement, openingIndex)
    if (closingIndex >= 0) {
      processTableDefinition(catalog, relation, statement.slice(openingIndex + 1, closingIndex), !match[1])
    }
    return
  }

  match = statement.match(new RegExp(`^drop\\s+table\\s+(?:if\\s+exists\\s+)?${QUALIFIED_SOURCE}`, 'i'))
  if (match) {
    const relation = qualifiedName(match[1], match[2])
    const key = relationKey(relation.schema, relation.name)
    catalog.tables.delete(key)
    catalog.forceRls.delete(key)
    for (const [itemKey, item] of catalog.constraints) {
      if (item.schema === relation.schema && item.relation === relation.name) catalog.constraints.delete(itemKey)
    }
    return
  }

  if (processAlterTable(catalog, statement)) return

  match = statement.match(new RegExp(`^create\\s+(?:or\\s+replace\\s+)?view\\s+${QUALIFIED_SOURCE}(?:\\s|$)`, 'i'))
  if (match) {
    const view = qualifiedName(match[1], match[2])
    catalog.views.set(relationKey(view.schema, view.name), view)
    catalog.tables.delete(relationKey(view.schema, view.name))
    return
  }

  match = statement.match(new RegExp(`^drop\\s+(?:materialized\\s+)?view\\s+(?:if\\s+exists\\s+)?${QUALIFIED_SOURCE}`, 'i'))
  if (match) {
    const view = qualifiedName(match[1], match[2])
    catalog.views.delete(relationKey(view.schema, view.name))
    return
  }

  if (processCreateFunction(catalog, statement)) return
  if (processDropFunction(catalog, statement)) return
  if (processStaticTrigger(catalog, statement)) return
  if (processPolicy(catalog, statement)) return
  if (processIndex(catalog, statement)) return
  if (processExtension(catalog, statement)) return
  if (processBucketInsert(catalog, statement)) return

  match = statement.match(new RegExp(`^alter\\s+publication\\s+(${IDENTIFIER_SOURCE})\\s+add\\s+table\\s+${QUALIFIED_SOURCE}`, 'i'))
  if (match) {
    const publication = normalizeIdentifier(match[1])
    const relation = qualifiedName(match[2], match[3])
    catalog.publications.set(`${publication}:${relationKey(relation.schema, relation.name)}`, {
      publication,
      ...relation,
    })
  }
}

/** Build the expected final catalog from ordered migration file contents. */
export function buildMigrationCatalog(migrations) {
  const catalog = createEmptyCatalog()
  catalog.migrationFiles = migrations.map((migration) => migration.name)

  for (const migration of migrations) {
    for (const statement of splitSqlStatements(migration.sql)) {
      processStatement(catalog, statement)
    }
  }

  return catalog
}

export function loadMigrationFiles(directory = resolve('supabase/migrations')) {
  const migrationDirectory = resolve(directory)
  return readdirSync(migrationDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort()
    .map((name) => ({
      name,
      sql: readFileSync(resolve(migrationDirectory, name), 'utf8').replace(/^\uFEFF/, ''),
    }))
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return 'null'
  return `'${String(value).replace(/'/g, "''")}'`
}

function expectedRows(catalog) {
  const rows = []
  const add = (category, schema, name, parent = null, expected = null) => {
    rows.push({ category, schema, name, parent, expected })
  }

  for (const table of sortedValues(catalog.tables, (item) => relationKey(item.schema, item.name))) {
    if (table.schema !== 'public') continue
    add('table', table.schema, table.name)
    for (const column of [...table.columns].sort()) add('column', table.schema, column, table.name)
  }
  for (const view of sortedValues(catalog.views, (item) => relationKey(item.schema, item.name))) {
    if (view.schema === 'public') add('view', view.schema, view.name)
  }
  for (const item of sortedValues(catalog.functions, (value) => functionKey(value.schema, value.name, value.argumentTypes))) {
    if (item.schema === 'public') add('function', item.schema, item.name, item.argumentTypes)
  }
  for (const item of sortedValues(catalog.triggers, (value) => childKey(value.schema, value.relation, value.name))) {
    if (item.schema === 'public') add('trigger', item.schema, item.name, item.relation)
  }
  for (const item of sortedValues(catalog.policies, (value) => childKey(value.schema, value.relation, value.name))) {
    const category = item.schema === 'storage' ? 'storage_policy' : 'policy'
    add(category, item.schema, item.name, item.relation)
  }
  for (const item of sortedValues(catalog.indexes, (value) => relationKey(value.schema, value.name))) {
    if (item.relationSchema === 'public') add('index', item.schema, item.name, item.relation, item.relationSchema)
  }
  for (const item of sortedValues(catalog.constraints, (value) => childKey(value.schema, value.relation, value.name))) {
    if (item.schema === 'public') add('constraint', item.schema, item.name, item.relation)
  }
  for (const item of sortedValues(catalog.forceRls, (value) => relationKey(value.schema, value.name))) {
    if (item.schema === 'public') add('force_rls', item.schema, item.name)
  }
  for (const item of sortedValues(catalog.extensions, (value) => value.name)) {
    if (item.name === 'pgcrypto') add('extension', item.schema, item.name)
  }
  for (const item of sortedValues(catalog.buckets, (value) => value.id)) {
    add('storage_bucket', 'storage', item.id, item.name, String(item.isPublic))
  }
  for (const item of sortedValues(catalog.publications, (value) => `${value.publication}:${relationKey(value.schema, value.name)}`)) {
    if (item.publication === 'supabase_realtime') add('publication', item.schema, item.name, item.publication)
  }

  return rows.sort((left, right) => {
    const leftKey = `${left.category}:${left.schema}:${left.parent ?? ''}:${left.name}`
    const rightKey = `${right.category}:${right.schema}:${right.parent ?? ''}:${right.name}`
    return leftKey.localeCompare(rightKey)
  })
}

/** Emit one read-only PostgreSQL query suitable for the Supabase SQL Editor. */
export function generateCatalogAuditSql(catalog) {
  const rows = expectedRows(catalog)
  if (rows.length === 0) throw new Error('No catalog objects were discovered in the migrations.')

  const values = rows.map((row) => `    (${[
    row.category,
    row.schema,
    row.name,
    row.parent,
    row.expected,
  ].map(sqlLiteral).join(', ')})`).join(',\n')
  const newestMigration = catalog.migrationFiles.at(-1) ?? 'unknown'

  return `-- D-Connect Supabase catalog audit
-- Generated from ${catalog.migrationFiles.length} migration(s), ordered lexicographically through ${newestMigration}.
-- Read-only: this query only reads PostgreSQL and Supabase catalog tables.
with expected(category, schema_name, object_name, parent_name, expected_value) as (
  values
${values}
), audited as (
  select
    expected.*,
    case expected.category
      when 'table' then exists (
        select 1
        from pg_catalog.pg_class relation
        join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
        where namespace.nspname = expected.schema_name
          and relation.relname = expected.object_name
          and relation.relkind in ('r', 'p')
      )
      when 'view' then exists (
        select 1
        from pg_catalog.pg_class relation
        join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
        where namespace.nspname = expected.schema_name
          and relation.relname = expected.object_name
          and relation.relkind in ('v', 'm')
      )
      when 'function' then pg_catalog.to_regprocedure(
        pg_catalog.format('%I.%I(%s)', expected.schema_name, expected.object_name, expected.parent_name)
      ) is not null
      when 'column' then exists (
        select 1
        from pg_catalog.pg_attribute attribute
        join pg_catalog.pg_class relation on relation.oid = attribute.attrelid
        join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
        where namespace.nspname = expected.schema_name
          and relation.relname = expected.parent_name
          and attribute.attname = expected.object_name
          and attribute.attnum > 0
          and not attribute.attisdropped
      )
      when 'index' then exists (
        select 1
        from pg_catalog.pg_class index_relation
        join pg_catalog.pg_namespace index_namespace on index_namespace.oid = index_relation.relnamespace
        join pg_catalog.pg_index index_metadata on index_metadata.indexrelid = index_relation.oid
        join pg_catalog.pg_class table_relation on table_relation.oid = index_metadata.indrelid
        join pg_catalog.pg_namespace table_namespace on table_namespace.oid = table_relation.relnamespace
        where index_namespace.nspname = expected.schema_name
          and index_relation.relname = expected.object_name
          and table_namespace.nspname = expected.expected_value
          and table_relation.relname = expected.parent_name
      )
      when 'constraint' then exists (
        select 1
        from pg_catalog.pg_constraint constraint_metadata
        join pg_catalog.pg_class relation on relation.oid = constraint_metadata.conrelid
        join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
        where namespace.nspname = expected.schema_name
          and relation.relname = expected.parent_name
          and constraint_metadata.conname = expected.object_name
      )
      when 'force_rls' then exists (
        select 1
        from pg_catalog.pg_class relation
        join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
        where namespace.nspname = expected.schema_name
          and relation.relname = expected.object_name
          and relation.relrowsecurity
          and relation.relforcerowsecurity
      )
      when 'trigger' then exists (
        select 1
        from pg_catalog.pg_trigger trigger_metadata
        join pg_catalog.pg_class relation on relation.oid = trigger_metadata.tgrelid
        join pg_catalog.pg_namespace namespace on namespace.oid = relation.relnamespace
        where namespace.nspname = expected.schema_name
          and relation.relname = expected.parent_name
          and trigger_metadata.tgname = expected.object_name
          and not trigger_metadata.tgisinternal
      )
      when 'policy' then exists (
        select 1
        from pg_catalog.pg_policies policy
        where policy.schemaname = expected.schema_name
          and policy.tablename = expected.parent_name
          and policy.policyname = expected.object_name
      )
      when 'storage_policy' then exists (
        select 1
        from pg_catalog.pg_policies policy
        where policy.schemaname = expected.schema_name
          and policy.tablename = expected.parent_name
          and policy.policyname = expected.object_name
      )
      when 'extension' then exists (
        select 1
        from pg_catalog.pg_extension extension_metadata
        join pg_catalog.pg_namespace namespace on namespace.oid = extension_metadata.extnamespace
        where extension_metadata.extname = expected.object_name
          and namespace.nspname = expected.schema_name
      )
      when 'storage_bucket' then exists (
        select 1
        from storage.buckets bucket
        where bucket.id = expected.object_name
          and bucket.name = expected.parent_name
          and bucket.public = expected.expected_value::boolean
      )
      when 'publication' then exists (
        select 1
        from pg_catalog.pg_publication_tables publication_table
        where publication_table.pubname = expected.parent_name
          and publication_table.schemaname = expected.schema_name
          and publication_table.tablename = expected.object_name
      )
      else false
    end as is_present
  from expected
), reported as (
  select
    category,
    case category
      when 'function' then pg_catalog.format('%I.%I(%s)', schema_name, object_name, parent_name)
      when 'column' then pg_catalog.format('%I.%I.%I', schema_name, parent_name, object_name)
      when 'index' then pg_catalog.format('%I.%I on %I.%I', schema_name, object_name, expected_value, parent_name)
      when 'constraint' then pg_catalog.format('%I.%I on %I.%I', schema_name, object_name, schema_name, parent_name)
      when 'trigger' then pg_catalog.format('%I.%I on %I.%I', schema_name, object_name, schema_name, parent_name)
      when 'policy' then pg_catalog.format('%I.%I on %I.%I', schema_name, object_name, schema_name, parent_name)
      when 'storage_policy' then pg_catalog.format('%I.%I on %I.%I', schema_name, object_name, schema_name, parent_name)
      when 'publication' then pg_catalog.format('%I contains %I.%I', parent_name, schema_name, object_name)
      when 'storage_bucket' then pg_catalog.format('%I (public=%s)', object_name, expected_value)
      else pg_catalog.format('%I.%I', schema_name, object_name)
    end as catalog_object,
    case when is_present then 'PASS' else 'FAIL' end as status,
    is_present
  from audited
)
select category, catalog_object, status
from reported
order by is_present asc, category, catalog_object;
`
}

function parseArguments(argumentsList) {
  let migrationDirectory = resolve('supabase/migrations')
  for (let index = 0; index < argumentsList.length; index += 1) {
    if (argumentsList[index] === '--migrations-dir') {
      if (!argumentsList[index + 1]) throw new Error('--migrations-dir requires a directory path.')
      migrationDirectory = resolve(argumentsList[index + 1])
      index += 1
    } else if (argumentsList[index] === '--help' || argumentsList[index] === '-h') {
      return { help: true, migrationDirectory }
    } else {
      throw new Error(`Unknown argument: ${argumentsList[index]}`)
    }
  }
  return { help: false, migrationDirectory }
}

function runCli() {
  const options = parseArguments(process.argv.slice(2))
  if (options.help) {
    process.stdout.write('Usage: node scripts/generate-supabase-catalog-audit.mjs [--migrations-dir <path>]\n')
    return
  }
  const migrations = loadMigrationFiles(options.migrationDirectory)
  process.stdout.write(generateCatalogAuditSql(buildMigrationCatalog(migrations)))
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : ''
if (invokedPath === import.meta.url) runCli()
