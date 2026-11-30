/**
 * Where a recipe variable's value comes from, and what the platform does with it.
 *
 * ## Why the schema's pattern is not enough
 *
 * For user and ticket-image values, `variableSource` in the JSON Schema bounds the NAMESPACE and
 * nothing else: `user\.fiscal\.[a-z][a-z0-9_]*`, `user\.[a-z][a-z0-9_]*` and
 * `ticket\.extracted\.[a-z][a-z0-9_]*`. Measured against the reference validator, `user.fiscal.rfk` and `user.nombre` are both **valid
 * documents**. They publish, reach a worker, resolve to nothing, and fail the ticket with
 * `variable_missing` — for a typo that three validation layers looked at and accepted.
 *
 * The parts of the source that are genuinely closed therefore belong in the contract next to the
 * namespaces, and this module is those parts. It answers, once, what the Modeler asks at authoring
 * time and the Generator asks at execution time:
 *
 * - which user values exist, and which of them may be bound at all
 * - what the platform will do to a value read off a ticket
 * - which values the account holder supplies with a ticket, and what shape they must have
 *
 * ## The two halves are closed differently, on purpose
 *
 * **{@link USER_FIELDS} is a closed set.** Its leaves are columns the API owns; a source outside
 * the set cannot resolve, so offering it or accepting it is a defect either way.
 *
 * **{@link TICKET_VALUE_KINDS} closes the vocabulary, not the membership.** A recipe may ask the
 * model for any field a portal needs — closing that would mean refusing a value the platform can
 * perfectly well extract. What is closed is which leaf names carry a normalizer, and that matters
 * more than it looks: the leaf of `ticket.extracted.<leaf>` is *both* the JSON key the vision model
 * is asked to return *and* the selector of the normalizer applied to the answer. `total` becomes
 * `1234.50`; `total_venta` is passed through as the model wrote it, `$ 1,234.50`, straight into the
 * portal's amount field. Two leaf names for the same concept are not synonyms here — one works and
 * one quietly does not.
 *
 * **{@link TICKET_REQUEST_FIELDS} is a closed set, and the schema closes it too.** These are the
 * values a person supplies *with* the ticket rather than values printed on it. Each is a column the
 * API writes at upload, so the schema names every one of them exactly instead of bounding a
 * namespace: there is no typo here that validates.
 *
 * ## How the mirrors stay in step
 *
 * `schemas/variable-catalog.v1.json` is the artefact; this module and `VariableCatalog.cs` are both
 * mirrors of it. `scripts/verify-contract-parity.mjs` compares this module against the file entry
 * for entry and in order, and each consumer holds its own coverage test against the same artefact
 * — the Generator that it resolves every bindable field and normalizes every catalogued leaf, the
 * Modeler that it offers every bindable field and steers authors onto the catalogued leaves.
 *
 * @module
 */

// ── user fields ───────────────────────────────────────────────────────────────────────────────

/**
 * Whether a recipe may bind a stored user value.
 *
 * `bindable` — the Generator resolves it, so a variable may declare it as its source.
 *
 * `stored_only` — the platform holds the value but no recipe can act on it. This is not an
 * oversight to be fixed by adding it to the resolver: a variable is only ever rendered into the
 * `value` of a `fill`/`select` or the `url` of a `goto`, and the three boolean fiscal flags have no
 * text form a Mexican portal accepts. `check` and `uncheck` take no value, and the condition types
 * (`element_exists`, `element_absent`, `url_matches`) read the page rather than a variable, so
 * there is no verb through which a yes/no could act. Making these bindable needs a contract
 * addition — a condition that reads a variable — not a catalogue edit.
 *
 * They are catalogued anyway, and this is the point of the field: an author auditing which of their
 * profile data a recipe covers must be able to see that these exist and why they are not on offer.
 * A silent omission looks like a complete list.
 */
export type UserFieldSupport = 'bindable' | 'stored_only'

/**
 * Whether the platform can promise the field has a value.
 *
 * `always` — every write path validates it as non-empty, so a completed fiscal profile has it. A
 * required variable bound to one of these cannot fail resolution for want of a value. The fiscal
 * e-mail joined this group in 2.8.0: it is where the merchant sends the invoice, so the API
 * requires it when the profile is saved and refuses a ticket from an account that lacks it
 * (`fiscal_data_required`). A profile saved before that rule can still be missing it, and such an
 * account cannot upload until it is completed.
 *
 * `optional` — the platform accepts a profile without it. That covers the nullable columns and also
 * two that are `NOT NULL` and still reachable as an empty string: `user.email` and `user.name` come
 * from the identity provider through a helper whose documented contract is "a value that fits,
 * possibly empty". A required variable bound to an `optional` field will fail some users' tickets,
 * which is sometimes exactly right — the portal refuses the invoice without it — and sometimes a
 * recipe defect. The Modeler says which it is at the moment of binding, so the choice is made
 * knowingly rather than discovered in the review queue.
 */
export type UserFieldAvailability = 'always' | 'optional'

/** One value the platform stores about the account holder. */
export interface UserFieldDefinition {
  /** The canonical `source` a recipe variable declares, e.g. `user.fiscal.rfc`. */
  readonly source: string
  readonly support: UserFieldSupport
  readonly availability: UserFieldAvailability
}

/**
 * Every value the platform stores about the account holder, in the order the artefact lists them.
 *
 * The order is part of the mirror: parity is compared positionally, so an entry moved in one half
 * and not the other is a failure rather than a silent difference in enumeration order.
 */
export const USER_FIELDS: readonly UserFieldDefinition[] = [
  { source: 'user.email', support: 'bindable', availability: 'optional' },
  { source: 'user.name', support: 'bindable', availability: 'optional' },
  { source: 'user.fiscal.rfc', support: 'bindable', availability: 'always' },
  { source: 'user.fiscal.legal_name', support: 'bindable', availability: 'always' },
  { source: 'user.fiscal.tax_regime', support: 'bindable', availability: 'always' },
  { source: 'user.fiscal.email', support: 'bindable', availability: 'always' },
  { source: 'user.fiscal.postal_code', support: 'bindable', availability: 'always' },
  { source: 'user.fiscal.street', support: 'bindable', availability: 'optional' },
  { source: 'user.fiscal.exterior_number', support: 'bindable', availability: 'optional' },
  { source: 'user.fiscal.interior_number', support: 'bindable', availability: 'optional' },
  { source: 'user.fiscal.neighborhood', support: 'bindable', availability: 'optional' },
  { source: 'user.fiscal.municipality', support: 'bindable', availability: 'optional' },
  { source: 'user.fiscal.state', support: 'bindable', availability: 'optional' },
  { source: 'user.fiscal.reference', support: 'bindable', availability: 'optional' },
  { source: 'user.fiscal.country', support: 'bindable', availability: 'always' },
  { source: 'user.fiscal.is_foreign', support: 'stored_only', availability: 'always' },
  {
    source: 'user.fiscal.is_politically_exposed',
    support: 'stored_only',
    availability: 'always'
  },
  { source: 'user.fiscal.declares_ieps', support: 'stored_only', availability: 'always' }
] as const

/** The inventory keyed by source, for an O(1) lookup. */
const USER_FIELD_BY_SOURCE: ReadonlyMap<string, UserFieldDefinition> = new Map(
  USER_FIELDS.map((field) => [field.source, field])
)

/** The sources a recipe variable may declare, in catalogue order. */
export const BINDABLE_USER_FIELD_SOURCES: readonly string[] = USER_FIELDS.filter(
  (field) => field.support === 'bindable'
).map((field) => field.source)

/**
 * The definition behind a user source, or `null` when the platform stores no such value.
 *
 * Complexity: O(1).
 *
 * @param source - A variable's declared source.
 */
export function findUserField(source: string | null | undefined): UserFieldDefinition | null {
  if (source === null || source === undefined) return null
  return USER_FIELD_BY_SOURCE.get(source) ?? null
}

/**
 * Whether a source names a user value a recipe may bind.
 *
 * Narrower than the schema's prefix pattern on purpose: the pattern answers "could this be a user
 * field", this answers "is it one the Generator will resolve". A `user.*` source that fails here is
 * either a typo or a `stored_only` field, and both are worth saying before the recipe ships.
 *
 * Complexity: O(1).
 *
 * @param source - A variable's declared source.
 */
export function isBindableUserField(source: string | null | undefined): boolean {
  return findUserField(source)?.support === 'bindable'
}

// ── ticket fields ─────────────────────────────────────────────────────────────────────────────

/** What the platform does to a value the vision model read off the ticket. */
export type TicketValueKind = 'text' | 'tax_id' | 'postal_code' | 'amount' | 'date'

/** The leaf names that select one normalizer. */
export interface TicketValueKindDefinition {
  readonly kind: Exclude<TicketValueKind, 'text'>
  /** Leaf names that map to {@link kind}, in artefact order. */
  readonly leaves: readonly string[]
}

/**
 * The normalizer applied when a leaf matches no catalogued name.
 *
 * Whitespace is collapsed and nothing else. It is the only transformation that is safe on a value
 * whose meaning is unknown — and it is also why a mis-named amount reaches a portal with its
 * currency symbol still attached.
 */
export const TICKET_DEFAULT_VALUE_KIND: TicketValueKind = 'text'

/** Leaf names that carry a normalizer, in artefact order. */
export const TICKET_VALUE_KINDS: readonly TicketValueKindDefinition[] = [
  { kind: 'tax_id', leaves: ['rfc', 'tax_id', 'taxid'] },
  { kind: 'postal_code', leaves: ['postal_code', 'codigo_postal', 'cp', 'zip'] },
  {
    kind: 'amount',
    leaves: ['total', 'amount', 'importe', 'monto', 'subtotal', 'iva', 'impuesto']
  },
  { kind: 'date', leaves: ['date', 'fecha', 'issue_date', 'fecha_emision', 'ticket_date'] }
] as const

/** Leaf name to value kind, for an O(1) lookup. */
const TICKET_KIND_BY_LEAF: ReadonlyMap<string, TicketValueKind> = new Map(
  TICKET_VALUE_KINDS.flatMap((entry) =>
    entry.leaves.map((leaf) => [leaf, entry.kind as TicketValueKind] as const)
  )
)

/**
 * The last dot-separated segment of a canonical source.
 *
 * @param source - A variable's declared source, e.g. `ticket.extracted.total`.
 * @returns The leaf, or the whole string when it carries no dot.
 */
export function leafOfSource(source: string): string {
  const lastDot = source.lastIndexOf('.')
  return lastDot >= 0 && lastDot < source.length - 1 ? source.slice(lastDot + 1) : source
}

/**
 * What the platform will do to the value read for a ticket source.
 *
 * Complexity: O(1).
 *
 * @param source - A `ticket.extracted.*` source, or its bare leaf.
 * @returns The normalizer that will be applied, {@link TICKET_DEFAULT_VALUE_KIND} when the leaf
 * carries none.
 */
export function ticketValueKindOf(source: string | null | undefined): TicketValueKind {
  if (source === null || source === undefined) return TICKET_DEFAULT_VALUE_KIND
  return TICKET_KIND_BY_LEAF.get(leafOfSource(source)) ?? TICKET_DEFAULT_VALUE_KIND
}

// ── ticket request fields ─────────────────────────────────────────────────────────────────────

/**
 * One value the account holder supplies with a ticket.
 *
 * Not to be confused with a ticket field: nothing here is read off the image. The vision model is
 * never asked for it, it is not persisted as an extracted field, and it is not part of what makes
 * two tickets the same purchase.
 */
export interface TicketRequestFieldDefinition {
  /** The canonical `source` a recipe variable declares, e.g. `ticket.cfdi_use`. */
  readonly source: string
  /**
   * ECMA-262 pattern the value must match, anchored.
   *
   * The value is typed into a third party's form, so it is checked where it enters the platform
   * (the API, at upload) and again where it is used (the executor, before the portal opens). A
   * pattern in the contract is what lets those two checks be the same check.
   */
  readonly pattern: string
  /**
   * What the executor resolves when the ticket carries no value, or `null` when there is none.
   *
   * With a default, a field is always available to a required variable: a ticket uploaded by a
   * client that sent nothing still resolves, to the same value every client shows as its default.
   * Without one (`null`) a missing value stays missing, on purpose: it is for a datum the platform
   * has no honest value to assume, such as whether a card receipt was credit or debit.
   */
  readonly defaultValue: string | null
  /**
   * The values this field may take for each tax regime (the SAT `c_RegimenFiscal` code), or `null`
   * when the field is not narrowed by regime.
   *
   * A regime that is not a key is not restricted either: the table says what is known to be
   * refused, never that an unlisted regime is. The platform checks it where the value enters (the
   * API, at upload) and a client uses it to offer only values that will be accepted.
   */
  readonly valuesByTaxRegime: Readonly<Record<string, readonly string[]>> | null
}

/** Uses of CFDI that a purchase made by a business or a person with business income can carry. */
const CFDI_USES_GENERAL: readonly string[] = [
  'G01',
  'G02',
  'G03',
  'I01',
  'I02',
  'I03',
  'I04',
  'I05',
  'I06',
  'I07',
  'I08'
]

/** Personal deductions (the `D` codes), which only taxpayers who can deduct them may declare. */
const CFDI_USES_DEDUCTIONS: readonly string[] = [
  'D01',
  'D02',
  'D03',
  'D04',
  'D05',
  'D06',
  'D07',
  'D08',
  'D09',
  'D10'
]

/** The use every regime accepts: an invoice with no tax effect. */
const CFDI_USE_NO_FISCAL_EFFECTS = 'S01'

/** Regimes that take the general uses and S01. */
const CFDI_USES_GENERAL_AND_NONE: readonly string[] = [
  ...CFDI_USES_GENERAL,
  CFDI_USE_NO_FISCAL_EFFECTS
]

/** Regimes that take the personal deductions and S01. */
const CFDI_USES_DEDUCTIONS_AND_NONE: readonly string[] = [
  ...CFDI_USES_DEDUCTIONS,
  CFDI_USE_NO_FISCAL_EFFECTS
]

/** Regimes that take everything a purchase can carry. */
const CFDI_USES_ALL: readonly string[] = [
  ...CFDI_USES_GENERAL,
  ...CFDI_USES_DEDUCTIONS,
  CFDI_USE_NO_FISCAL_EFFECTS
]

/**
 * The CFDI uses a purchase can carry for each tax regime, in the artefact's order.
 *
 * Observed on the invoicing portal of Walmart de México (`GetCatalogoUsoCfdi`) for each regime on
 * 2026-11-29, and narrower than the SAT's `c_UsoCFDI` annex on purpose: payroll (`CN01`), payments
 * (`CP01`) and returns are not the use of a purchase ticket. The SAT's annex remains the authority.
 * `scripts/verify-contract-parity.mjs` holds this table against the artefact entry for entry.
 */
const CFDI_USES_BY_TAX_REGIME: Readonly<Record<string, readonly string[]>> = {
  '601': CFDI_USES_GENERAL_AND_NONE,
  '603': CFDI_USES_GENERAL_AND_NONE,
  '605': CFDI_USES_DEDUCTIONS_AND_NONE,
  '606': CFDI_USES_ALL,
  '607': CFDI_USES_DEDUCTIONS_AND_NONE,
  '608': CFDI_USES_DEDUCTIONS_AND_NONE,
  '610': [CFDI_USE_NO_FISCAL_EFFECTS],
  '611': CFDI_USES_DEDUCTIONS_AND_NONE,
  '612': CFDI_USES_ALL,
  '614': CFDI_USES_DEDUCTIONS_AND_NONE,
  '615': CFDI_USES_DEDUCTIONS_AND_NONE,
  '616': [CFDI_USE_NO_FISCAL_EFFECTS],
  '620': CFDI_USES_GENERAL_AND_NONE,
  '621': CFDI_USES_GENERAL_AND_NONE,
  '622': CFDI_USES_GENERAL_AND_NONE,
  '623': CFDI_USES_GENERAL_AND_NONE,
  '624': CFDI_USES_GENERAL_AND_NONE,
  '625': CFDI_USES_ALL,
  '626': CFDI_USES_GENERAL_AND_NONE
}

/**
 * Every value the account holder supplies with a ticket, in the order the artefact lists them.
 *
 * `ticket.cfdi_use` is the SAT `c_UsoCFDI` code chosen at upload. Its pattern is the shape of
 * that catalogue's codes (`G03`, `D10`, `S01`), not its membership; which of them a given tax
 * regime may declare is `valuesByTaxRegime`, narrower than the SAT's annex because payroll,
 * payments and returns are not the use of a purchase ticket.
 *
 * `ticket.payment_form` is the SAT `c_FormaPago` code (`04` credit card, `28` debit card…) the user
 * states when the ticket does not print it. Its pattern is the two-digit shape of that catalogue,
 * and it has no default: a card receipt that names only a brand gives nothing to assume, and a
 * wrong payment form in an issued CFDI can be undone only by cancelling it.
 */
export const TICKET_REQUEST_FIELDS: readonly TicketRequestFieldDefinition[] = [
  {
    source: 'ticket.cfdi_use',
    pattern: '^[A-Z]{1,2}[0-9]{2}$',
    defaultValue: 'G03',
    valuesByTaxRegime: CFDI_USES_BY_TAX_REGIME
  },
  {
    source: 'ticket.payment_form',
    pattern: '^[0-9]{2}$',
    defaultValue: null,
    valuesByTaxRegime: null
  }
] as const

/** The request fields keyed by source, for an O(1) lookup. */
const TICKET_REQUEST_FIELD_BY_SOURCE: ReadonlyMap<string, TicketRequestFieldDefinition> = new Map(
  TICKET_REQUEST_FIELDS.map((field) => [field.source, field])
)

/** The sources of {@link TICKET_REQUEST_FIELDS}, in catalogue order. */
export const TICKET_REQUEST_FIELD_SOURCES: readonly string[] = TICKET_REQUEST_FIELDS.map(
  (field) => field.source
)

/**
 * The definition behind a ticket request source, or `null` when it is not one.
 *
 * Complexity: O(1).
 *
 * @param source - A variable's declared source.
 */
export function findTicketRequestField(
  source: string | null | undefined
): TicketRequestFieldDefinition | null {
  if (source === null || source === undefined) return null
  return TICKET_REQUEST_FIELD_BY_SOURCE.get(source) ?? null
}

/**
 * Whether a value has the shape its request field requires.
 *
 * Complexity: O(n) in the length of the value, for a pattern with no backtracking.
 *
 * @param source - A ticket request source, e.g. `ticket.cfdi_use`.
 * @param value - The value to check.
 * @returns `false` when the source is not a request field or the value does not match its pattern.
 */
export function isValidTicketRequestValue(
  source: string | null | undefined,
  value: string | null | undefined
): boolean {
  const field = findTicketRequestField(source)
  if (field === null || value === null || value === undefined) return false
  return new RegExp(field.pattern).test(value)
}

/**
 * The values a request field may take for a tax regime, or `null` when none is restricted.
 *
 * Complexity: O(1).
 *
 * @param source - A ticket request source, e.g. `ticket.cfdi_use`.
 * @param taxRegime - The user's SAT `c_RegimenFiscal` code, e.g. `605`.
 * @returns The allowed values in catalogue order, or `null` when the source is not a request field,
 *   the field is not narrowed by regime, or the regime is not one the table lists.
 */
export function ticketRequestValuesForTaxRegime(
  source: string | null | undefined,
  taxRegime: string | null | undefined
): readonly string[] | null {
  const table = findTicketRequestField(source)?.valuesByTaxRegime
  if (table === null || table === undefined) return null
  if (taxRegime === null || taxRegime === undefined) return null
  return Object.hasOwn(table, taxRegime) ? table[taxRegime] : null
}

/**
 * Whether a tax regime may use a value of a request field.
 *
 * Only a value the table lists as refused for that regime is `false`: a field that is not narrowed,
 * an unlisted regime, or an unknown regime allows everything, because the table says what is known
 * to be refused and never that what it omits is allowed. The shape of the value is a separate
 * check, {@link isValidTicketRequestValue}.
 *
 * Complexity: O(k) in the values listed for the regime.
 *
 * @param source - A ticket request source, e.g. `ticket.cfdi_use`.
 * @param value - The value to check, e.g. `G03`.
 * @param taxRegime - The user's SAT `c_RegimenFiscal` code, e.g. `605`.
 */
export function isTicketRequestValueAllowedForTaxRegime(
  source: string | null | undefined,
  value: string | null | undefined,
  taxRegime: string | null | undefined
): boolean {
  const allowed = ticketRequestValuesForTaxRegime(source, taxRegime)
  if (allowed === null) return true
  return value !== null && value !== undefined && allowed.includes(value)
}

// ── artefact identity ─────────────────────────────────────────────────────────────────────────

/** File name of the artefact both mirrors reproduce. */
export const VARIABLE_CATALOG_FILE_NAME = 'variable-catalog.v1.json'

/** Version of the catalogue this module mirrors. */
export const VARIABLE_CATALOG_VERSION = 1
