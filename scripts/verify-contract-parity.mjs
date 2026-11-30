/**
 * Verifies that the TypeScript implementation of the recipe contract reproduces the fixture
 * manifest — the same manifest the C# reference implementation generated.
 *
 * This is the check that makes "one contract" a fact rather than an intention. Two hand-written
 * validators in two languages will drift; the only question is whether the drift is discovered by
 * a test or by a modeler whose recipe published locally and was rejected by the server.
 *
 * Run after `pnpm run build`:
 *
 *   node scripts/verify-contract-parity.mjs
 */

import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

const { validateRecipeDocument, computeHash } = require(
  join(packageRoot, 'dist', 'cjs', 'index.js')
)
const resources = require(join(packageRoot, 'dist', 'cjs', 'contract-resources.js'))

const manifest = resources.readManifest()
const fixtureFiles = resources.listFixtureNames()
const failures = []

// A manifest that lists fewer fixtures than the corpus would let a new fixture ship unverified.
const manifestFiles = manifest.fixtures.map((entry) => entry.file).sort()
if (JSON.stringify(manifestFiles) !== JSON.stringify(fixtureFiles)) {
  failures.push(
    `The manifest lists [${manifestFiles.join(', ')}] but the corpus holds [${fixtureFiles.join(', ')}].`
  )
}

for (const expectation of manifest.fixtures) {
  const json = resources.readFixture(expectation.file)
  const verdict = validateRecipeDocument(json)
  const hash = computeHash(json)

  if (verdict.isValid !== expectation.expectedValid) {
    failures.push(
      `${expectation.file}: expected isValid=${expectation.expectedValid}, got ${verdict.isValid} ` +
        `(${verdict.messages.join(' | ') || 'no issues'})`
    )
  }

  if (JSON.stringify(verdict.codes) !== JSON.stringify(expectation.expectedCodes)) {
    failures.push(
      `${expectation.file}: expected codes [${expectation.expectedCodes.join(', ')}], ` +
        `got [${verdict.codes.join(', ')}]`
    )
  }

  if (hash !== expectation.canonicalHash) {
    failures.push(
      `${expectation.file}: canonical hash mismatch — the C# canonicalizer produced ` +
        `${expectation.canonicalHash}, TypeScript produced ${hash}`
    )
  }
}

// ── variable catalogue ────────────────────────────────────────────────────────────────────────

// The catalogue closes what the schema's source pattern leaves open — which user fields exist and
// which ticket leaves carry a normalizer — so a mirror that has drifted from the artefact is a
// Modeler offering a field the Generator cannot resolve, or an amount reaching a portal with its
// currency symbol still attached. Compared positionally: order is part of the mirror.
const catalog = resources.readVariableCatalog()
const {
  USER_FIELDS,
  TICKET_VALUE_KINDS,
  TICKET_REQUEST_FIELDS,
  TICKET_DEFAULT_VALUE_KIND,
  VARIABLE_CATALOG_VERSION
} = require(join(packageRoot, 'dist', 'cjs', 'variable-catalog.js'))

if (catalog.catalog_version !== VARIABLE_CATALOG_VERSION) {
  failures.push(
    `variable catalogue: the artefact declares version ${catalog.catalog_version}, ` +
      `the TypeScript mirror ${VARIABLE_CATALOG_VERSION}.`
  )
}

const artefactUserFields = JSON.stringify(
  catalog.user_fields.fields.map((f) => [f.source, f.support, f.availability])
)
const mirrorUserFields = JSON.stringify(
  USER_FIELDS.map((f) => [f.source, f.support, f.availability])
)
if (artefactUserFields !== mirrorUserFields) {
  failures.push(
    `variable catalogue user_fields: the artefact holds ${artefactUserFields} but the ` +
      `TypeScript mirror holds ${mirrorUserFields}.`
  )
}

const artefactTicketKinds = JSON.stringify(
  catalog.ticket_fields.value_kinds.map((entry) => [entry.kind, entry.leaves])
)
const mirrorTicketKinds = JSON.stringify(
  TICKET_VALUE_KINDS.map((entry) => [entry.kind, entry.leaves])
)
if (artefactTicketKinds !== mirrorTicketKinds) {
  failures.push(
    `variable catalogue ticket value kinds: the artefact holds ${artefactTicketKinds} but the ` +
      `TypeScript mirror holds ${mirrorTicketKinds}.`
  )
}

if (catalog.ticket_fields.default_value_kind !== TICKET_DEFAULT_VALUE_KIND) {
  failures.push(
    `variable catalogue: the artefact's default ticket value kind is ` +
      `'${catalog.ticket_fields.default_value_kind}', the mirror's is '${TICKET_DEFAULT_VALUE_KIND}'.`
  )
}

const artefactRequestFields = JSON.stringify(
  catalog.ticket_request_fields.fields.map((f) => [
    f.source,
    f.pattern,
    f.default_value,
    f.values_by_tax_regime
  ])
)
const mirrorRequestFields = JSON.stringify(
  TICKET_REQUEST_FIELDS.map((f) => [f.source, f.pattern, f.defaultValue, f.valuesByTaxRegime])
)
if (artefactRequestFields !== mirrorRequestFields) {
  failures.push(
    `variable catalogue ticket_request_fields: the artefact holds ${artefactRequestFields} but ` +
      `the TypeScript mirror holds ${mirrorRequestFields}.`
  )
}

// A request field is a source the schema must accept, and the schema names each one exactly. A
// field catalogued here but missing from the validator's pattern would be offered by the Modeler
// and then rejected at publication; one whose default breaks its own pattern would fail every
// ticket that relied on the default. Both are checked against the built validator, not assumed.
for (const field of TICKET_REQUEST_FIELDS) {
  const probe = {
    schema_version: 2,
    variables: [{ name: 'probe', source: field.source, required: true }],
    actions: [{ id: 'open', action: 'goto', url: 'https://example.mx/' }],
    edges: [],
    completion: { assertions: [{ type: 'url_matches', pattern: '/' }] }
  }
  const codes = validateRecipeDocument(JSON.stringify(probe)).codes
  if (codes.includes('variable_source_unknown')) {
    failures.push(
      `variable catalogue: '${field.source}' is a ticket request field the validator rejects ` +
        'as a variable source.'
    )
  }
  if (field.defaultValue !== null && !new RegExp(field.pattern).test(field.defaultValue)) {
    failures.push(
      `variable catalogue: the default '${field.defaultValue}' of '${field.source}' does not ` +
        `match its own pattern ${field.pattern}.`
    )
  }

  // The same source must also be accepted as a fallback_source, and anything outside the request
  // fields must be refused as one: a fallback that read the ticket's own image would let a
  // misreading overrule nothing and a typo resolve to nothing, so only these sources qualify.
  const fallbackProbe = {
    ...probe,
    variables: [{ name: 'probe', source: 'ticket.extracted.probe', fallback_source: field.source }]
  }
  if (!validateRecipeDocument(JSON.stringify(fallbackProbe)).isValid) {
    failures.push(
      `variable catalogue: '${field.source}' is a ticket request field the validator rejects ` +
        'as a fallback_source.'
    )
  }

  // A value the table lists must have the shape the field's own pattern requires, or the table
  // would offer a user something the API rejects at upload. A regime key must be a three-digit SAT
  // c_RegimenFiscal code, and a regime must not list a value twice.
  for (const [regime, values] of Object.entries(field.valuesByTaxRegime ?? {})) {
    if (!/^[0-9]{3}$/.test(regime)) {
      failures.push(
        `variable catalogue: '${field.source}' narrows by '${regime}', which is not a regime code.`
      )
    }
    if (new Set(values).size !== values.length) {
      failures.push(
        `variable catalogue: '${field.source}' lists a value twice for regime ${regime}.`
      )
    }
    for (const value of values) {
      if (!new RegExp(field.pattern).test(value)) {
        failures.push(
          `variable catalogue: '${value}' listed for regime ${regime} does not match the ` +
            `pattern ${field.pattern} of '${field.source}'.`
        )
      }
    }
  }
}

const outsideFallback = {
  schema_version: 2,
  variables: [
    { name: 'probe', source: 'ticket.extracted.probe', fallback_source: 'user.fiscal.rfc' }
  ],
  actions: [{ id: 'open', action: 'goto', url: 'https://example.mx/' }],
  edges: [],
  completion: { assertions: [{ type: 'url_matches', pattern: '/' }] }
}
if (
  !validateRecipeDocument(JSON.stringify(outsideFallback)).codes.includes('variable_source_unknown')
) {
  failures.push(
    'variable catalogue: the validator accepts a fallback_source that is not a ticket request field.'
  )
}

if (failures.length > 0) {
  console.error('Contract parity FAILED:\n')
  for (const failure of failures) console.error(`  • ${failure}`)
  process.exit(1)
}

console.log(
  `Contract parity OK — ${manifest.fixtures.length} fixtures agree across C# and TypeScript, ` +
    `and the variable catalogue mirror reproduces its ${catalog.user_fields.fields.length} user ` +
    `fields, ${catalog.ticket_fields.value_kinds.length} ticket value kinds and ` +
    `${catalog.ticket_request_fields.fields.length} ticket request field(s).`
)
