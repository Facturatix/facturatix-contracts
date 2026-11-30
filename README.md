# Facturatix.Contracts / @facturatix/contracts

The canonical contract of the Facturatix platform, shipped twice from one source: a NuGet package
for the .NET services and an npm package for the Electron modeler. Both carry the same `schemas/`
directory and the same version number, published from the same commit.

## Why two packages

Three codebases have to agree on what a recipe _is_: the Modeler writes one, the API validates and
stores it, the Generator executes it. While that agreement lived only in prose, the three drifted —
the Modeler emitted `static_key` where the Generator read `value`, `timeout_ms` meant a sleep in one
place and a deadline in another, and no notion of "the portal confirmed" existed anywhere, so a run
succeeded by not throwing.

This package makes the agreement executable. The schema is one file, the fixtures are one corpus,
and both implementations of the validator must reproduce the same verdict on it.

## What's included

| Namespace / module                          | Contents                                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `schemas/recipe-execution.schema.v2.json`   | The recipe execution contract v2 (JSON Schema 2020-12) plus the semantic rules it cannot express                                           |
| `schemas/fixtures/`                         | 21 fixtures and a generated manifest with each one's verdict and canonical hash                                                            |
| `Facturatix.Contracts.Recipes`              | `RecipeSchemaV2`, `RecipeSchemaV2Validator`, `RecipeCanonicalJson`, `RecipeContractResources`                                              |
| `Facturatix.Contracts.Errors`               | `ApiErrorCodes` — the machine-readable `code` carried by every API `ProblemDetails`                                                        |
| `Facturatix.Contracts.Tickets` / `.Recipes` | Ticket and recipe-version lifecycle status constants, rejection reasons, execution channels, pilot consent codes and pilot abandon reasons |
| `@facturatix/contracts`                     | TypeScript mirror of the above, plus `@facturatix/contracts/fixtures` for loading the corpus in tests                                      |

## The recipe execution contract v2

A v2 document declares what to run, how to branch, and — the part v1 had no notion of — how to know
the portal actually finished:

```json
{
  "schema_version": 2,
  "variables": [{ "name": "rfc", "source": "user.fiscal.rfc", "required": true }],
  "actions": [
    { "id": "open", "action": "goto", "url": "https://facturacion.comercio.mx/" },
    {
      "id": "fill-rfc",
      "action": "fill",
      "locator": { "strategy": "role", "role": "textbox", "name": "RFC" },
      "value": "{{rfc}}"
    }
  ],
  "edges": [{ "from": "open", "to": "fill-rfc" }],
  "completion": {
    "mode": "all",
    "assertions": [
      {
        "type": "selector_text",
        "locator": { "strategy": "css", "value": "#resultado" },
        "contains": "solicitud completada"
      }
    ],
    "delivery": { "mode": "portal_email", "destination_binding": "user.fiscal.email" }
  }
}
```

Rules worth knowing before authoring one:

1. **Locators are structured, never Playwright source.** `{ "strategy": "role", "role": "textbox" }`,
   not `getByRole('textbox')`. Parsing code with a regex is how `getByLabel` silently became a CSS
   selector.
2. **`wait.duration_ms` and `timeout_ms` are different fields.** One is a sleep, the other a
   deadline.
3. **`press.key` is the only name for the key.** Not `static_key`, not `value`.
4. **The action allowlist is short on purpose**: `goto, click, fill, select, check, uncheck, press,
wait, wait_selector`. `dialog_accept`, `dialog_dismiss`, `popup`, `custom`, `upload` and
   `dblclick` are rejected — they are no-ops in the Generator, so allowing them would guarantee a
   false success. `download` is excluded permanently: Facturatix does not handle fiscal files.
5. **At least one terminal assertion is mandatory.** Finishing the last step is not evidence that
   the portal did anything.
6. **Unknown means invalid.** An unrecognised condition type, verb or property is a rejection at
   validation time — never a value quietly dropped at execution time.
7. **`select.options` is context, not an instruction.** It lists what the portal's `<select>`
   offered when the step was recorded, so whoever decides the value from a ticket chooses among
   the portal's real choices. The executor still selects exactly `value`.
8. **A variable's `source` is one of three namespaces or one exact name.** `user.*` and
   `user.fiscal.*` are what the platform stores about the account holder, `ticket.extracted.*` is
   what it reads off the ticket image, and `ticket.cfdi_use` and `ticket.payment_form` are values
   the account holder supplies when uploading the ticket (the CFDI use, and the SAT payment form
   when the ticket does not print it). Those two are not under `ticket.extracted.` on purpose:
   they are choices a person made, not something printed on the ticket, so the vision model is
   never asked for them.
9. **`fallback_source` fills a gap, never overrules a reading.** A variable may name a second
   source, which must be one of those user-supplied ticket values and must differ from `source`;
   it is read only when `source` yields nothing.
10. **A condition may ask about the data, not only the page.** `variable_present` and
    `variable_absent` take the name of a declared variable (`{ "type": "variable_present",
"variable": "calle" }`) and ask whether it resolved to a value for this ticket. They take no
    locator and no timeout, because nothing is waited for, and a variable the recipe does not
    declare is `variable_reference_unknown`. This is how a recipe fills a field only some profiles
    carry — a street, an interior number — and ticks «sin número» for the rest: binding an optional
    variable inside a fill, without the gate, fails every ticket whose profile lacks it with an
    unresolved placeholder.

## Canonical hash

`RecipeCanonicalJson` / `computeHash` implement RFC 8785 plus SHA-256. The Modeler hashes a document
before publishing, the API recomputes it on arrival, and a mismatch rejects the publication. That
only works if both implementations agree byte for byte, which required two explicit choices:

- Strings are escaped exactly as ECMAScript `JSON.stringify` escapes them. .NET escapes non-ASCII as
  `\uXXXX` by default, which would give every accented Spanish string a different hash per stack.
- Numbers are guaranteed equal only for integers — which is why every numeric field in the schema is
  declared `integer`.

## Installation

```bash
# .NET
dotnet add package Facturatix.Contracts --source "https://nuget.pkg.github.com/Facturatix/index.json"

# Node (registry: https://npm.pkg.github.com)
pnpm add @facturatix/contracts
```

## Usage

```csharp
using Facturatix.Contracts.Recipes;

var verdict = RecipeSchemaV2Validator.Validate(stepsJson);
if (!verdict.IsValid)
{
    // verdict.Codes are stable identifiers; verdict.Messages are for humans
    return Result.Failure(RecipeErrors.SchemaInvalid(verdict.Messages));
}

var hash = RecipeCanonicalJson.ComputeHash(stepsJson);
```

```ts
import { validateRecipeDocument, computeHash, API_ERROR_CODES } from '@facturatix/contracts'

const verdict = validateRecipeDocument(stepsJson)
if (!verdict.isValid) showErrors(verdict.messages)

const hash = computeHash(stepsJson)
```

## Entry points

| Import                            | Carries                                                                 | Safe in a browser bundle |
| --------------------------------- | ----------------------------------------------------------------------- | ------------------------ |
| `@facturatix/contracts/schema`    | Every closed vocabulary, the document types and the reference validator | Yes                      |
| `@facturatix/contracts`           | The above, plus the RFC 8785 canonicalizer                              | **No** — `node:crypto`   |
| `@facturatix/contracts/fixtures`  | The fixture corpus, read from disk                                      | **No** — `node:fs`       |
| `@facturatix/contracts/schemas/*` | The raw JSON Schema documents                                           | Yes                      |

The root is defined as `/schema` plus the canonicalizer, so a vocabulary added to `/schema` belongs
to both and the browser-safe entry cannot fall behind the root. Anything that bundles for a browser
— an Electron renderer, a Next.js client component — imports `/schema`.

Reaching for the root there does not fail at build time, which is what makes the mistake expensive:
Vite replaces `node:crypto` with a stub that throws when a property is read, so the module graph
dies while it is being evaluated and the app renders nothing at all. Node-based tests keep passing,
because in Node the import is legal. The Modeler pins the rule with an ESLint `no-restricted-imports`
entry over `src/renderer` and `src/shared`; a browser consumer without that guard should add one.

## Consumers

| Consumer                 | Package                        | Consumes directly                                                                                                                    | Mirrors, with a test as the gate                                                                                  |
| ------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| **facturatix-api**       | `Facturatix.Contracts` (NuGet) | `RecipeSchemaV2Validator`, `RecipeCanonicalJson`, `ApiErrorCodes`, the fixture corpus                                                | `InternalStatus` / `UserStatus` enums, `ExecutionAttemptOutcome`, `TicketRejectionReason` — `StatusContractTests` |
| **facturatix-generator** | `Facturatix.Contracts` (NuGet) | `RecipeSchemaV2Validator`, `RecipeCanonicalJson`, the status constants, `ExecutionChannelValues`, the fixture corpus                 | `ExecutionAttemptOutcome`, `DeliveryMode` — `StatusContractTests`                                                 |
| **facturatix-modeler**   | `@facturatix/contracts` (npm)  | schema, validator, canonicalizer, fixtures, `API_ERROR_CODES`, `RECIPE_VERSION_STATUS`, `PILOT_CONSENT_CODE`, `PILOT_ABANDON_REASON` | —                                                                                                                 |
| **facturatix-web-app**   | `@facturatix/contracts` (npm)  | `TICKET_REJECTION_REASON`                                                                                                            | —                                                                                                                 |

### Why some vocabularies are mirrored rather than consumed

The API's `InternalStatus` is an enum with behaviour attached, and the Generator's
`ExecutionAttemptOutcome` names a column this package does not own. Turning either into a direct
dependency would mean the three repositories could no longer be released independently: a status
added for one service would have to ship a contract version before the change that needed it could
merge.

The pattern is therefore **own constants plus a mirror test**, and the mirror test is a blocking
gate in every consumer's CI (plan task D7.1). It costs one test per vocabulary; what it buys is that
a drift is a build failure with a name, in the repository that caused it, instead of a value written
to a shared column that the other service silently fails to recognise.

Anything a consumer _branches on_ — the schema, the canonical hash, the error codes, the ticket
rejection reasons — is consumed directly, because there a divergence has no safe failure mode.

The rejection reasons are the clearest case. The API stores a code rather than a sentence so the
wording lives in the client and every user who hit the same problem reads the same explanation in
their own language. A code the client does not recognise therefore has no good outcome: it either
shows the user a raw `image_too_blurry`, or silently substitutes a message that is not about their
problem. That is why they ship here, in both halves, rather than being copied into each repository.

The API is the exception, and for a structural reason rather than a preference: its rejection
catalogue is an enum in the Domain layer, which is required to have no external dependencies, so it
cannot reference this package. It therefore mirrors the codes with `StatusContractTests` as the
gate, the same as the ticket statuses. The Web App, which has no such layering constraint, consumes
`TICKET_REJECTION_REASON` directly.

### The gate

Each of the three runs the fixture corpus in its own CI, and the two .NET services also run their
mirror tests there. Changing a rule here breaks the pipeline of any consumer that has not adopted it
— which is the entire purpose.

> The Generator used to carry a vendored `src/Contracts/` folder that built a second assembly also
> named `Facturatix.Contracts`. Whichever one won at restore time decided what "the contract" meant,
> and nothing recorded which had. It is gone, and a test asserts the contract types resolve from the
> package.

## Development

```bash
# .NET
dotnet build src/Facturatix.Contracts/Facturatix.Contracts.csproj
dotnet pack  src/Facturatix.Contracts/Facturatix.Contracts.csproj -c Release -o ./nupkg

# Node
pnpm install
pnpm run lint        # type-aware ESLint + Prettier
pnpm run typecheck   # both the CommonJS and the ESM targets
pnpm run build
pnpm run verify      # asserts the TypeScript validator reproduces the C#-generated manifest
```

The lint rules are type-aware on purpose. These files are the reference implementation three
services agree on, so an `any` that slips into the validator would make it accept a document the C#
half rejects — and the fixture corpus would not catch it, because both halves would be reading the
same fixture through different amounts of checking.

After changing a fixture, regenerate the manifest and commit both together:

```bash
dotnet run --project tools/generate-manifest -- schemas/fixtures
```

## Versioning

[Semantic Versioning](https://semver.org/), applied to both packages at once:

- **PATCH** — new constants, clarified messages
- **MINOR** — new optional contract fields, new error codes
- **MAJOR** — renaming or removing anything a consumer branches on

**2.11.0** adds the condition types `variable_present` and `variable_absent`
(`CONDITION_TYPES.VARIABLE_PRESENT` / `VARIABLE_ABSENT`, `RecipeSchemaV2.ConditionTypes.
VariablePresent` / `VariableAbsent`) and the condition property `variable`. Until now a condition
could only look at the page, so a recipe could not say «fill the street if the account holder has
one»: the placeholder of an optional variable that resolves to nothing fails the whole ticket. A
gated action runs when the condition holds and is skipped when it does not, and both outcomes leave
through a `true` and a `false` edge as with any other condition. MINOR because it is additive: an
older consumer rejects a recipe that uses the new types (unknown means invalid), which is why a
recipe adopts them only once the Generator that runs it understands them, and no existing document
changes meaning or hash.

**2.10.0** narrows a request field's values by the user's tax regime. The variable catalogue's
`ticket_request_fields` entries gain `values_by_tax_regime` (`TicketRequestFieldDefinition.
valuesByTaxRegime`), a map from a SAT `c_RegimenFiscal` code to the values the field may take, or
`null` for a field that is not narrowed. For `ticket.cfdi_use` it is the list of uses a purchase can
carry for each of the 19 regimes: a salaried employee (605) can declare `D01`–`D10` and `S01` but
not `G03`, the web-app's preselected default, and a ticket uploaded with it stopped inside the
merchant's portal, after the purchase had been claimed, because the portal does not offer it. The
list was observed on the invoicing portal of Walmart de México (`GetCatalogoUsoCfdi`) on 2026-11-29
and is narrower than the SAT's `c_UsoCFDI` annex on purpose — payroll `CN01`, payments `CP01` and
returns are not the use of a purchase ticket — so the SAT's annex remains the authority. A regime
outside the map is not restricted either: the table says what is known to be refused, never that
what it omits is allowed. `ticketRequestValuesForTaxRegime` and
`isTicketRequestValueAllowedForTaxRegime` (`VariableCatalog.TicketRequestValuesForTaxRegime` and
`IsTicketRequestValueAllowedForTaxRegime`) read it. It also adds the API error code
`cfdi_use_not_allowed_for_regime` (`API_ERROR_CODES.CFDI_USE_NOT_ALLOWED_FOR_REGIME`) for the upload
the API refuses on that ground. MINOR because it is additive: no existing document changes meaning
and no canonical hash moves.

**2.9.0** adds the variable source `ticket.payment_form`
(`VARIABLE_SOURCES.TICKET_PAYMENT_FORM` / `RecipeSchemaV2.VariableSources.TicketPaymentForm`) and
the variable property `fallback_source`. A card receipt does not always say whether the card was
credit or debit: a Bodega Aurrera ticket printed `TARJETA:Mastercard` and nothing else, and the
Walmart portal will not move past its payment screen without one of `04` credit card or `28`
debit card chosen. Nothing on that ticket says which, the vision model is told not to guess, and a
default would be wrong for every card of the other kind — an issued CFDI carrying the wrong payment
form can be undone only by cancelling it. The one party who knows is the account holder.

`ticket.payment_form` is the SAT `c_FormaPago` code the user states when uploading, in
`ticket_request_fields` beside `ticket.cfdi_use` but with `"default_value": null`: unlike the CFDI
use it has no value to assume, so a missing one stays missing (`TicketRequestFieldDefinition.
DefaultValue` and `defaultValue` become nullable). It is meant for a variable's `fallback_source`:
`{ "name": "forma_pago", "source": "ticket.extracted.forma_pago", "fallback_source":
"ticket.payment_form" }` reads what the ticket prints and, only when that yields nothing, what the
user stated. What the ticket says always wins — the fallback fills a gap and never overrules a
reading — and a recipe that declares none behaves exactly as before. Only a ticket request field
may be a fallback (`variable-fallback-is-request-field`); anything else is
`variable_source_unknown`, and a fallback equal to the variable's own source is `variable_invalid`.
MINOR because it is additive: no existing document changes meaning and no canonical hash moves.
Two fixtures join the corpus (21), a recipe using the fallback and one with three invalid ones.

**2.8.0** adds the error code `fiscal_data_required`
(`API_ERROR_CODES.FISCAL_DATA_REQUIRED` / `ApiErrorCodes.FiscalDataRequired`) and moves
`user.fiscal.email` from `optional` to `always` in the variable catalogue. Both are one decision.
A ticket used to be accepted from an account with no fiscal data, or with fiscal data and no
e-mail: the executor then stopped at `variable_missing` or `delivery_destination_invalid`, the
ticket went to review, it had already counted against the plan, and no rejection reason said
honestly what was wrong. The API now refuses that upload with its own code, before anything is
stored, and requires the fiscal e-mail when the profile is saved — it is where the merchant sends
the invoice, and the destination every `portal_email` recipe hands to the portal. A client
branches on the code to send the user to their profile instead of showing a generic 403.

With both rules in place a ticket that reaches a recipe belongs to an account whose fiscal e-mail
has a value, which is what `always` promises. A profile saved before 2.8.0 may still lack it; that
account cannot upload until it completes it. MINOR: a new code is additive, and the availability
change strengthens a promise without changing what any document means or moving a canonical hash.

**2.7.0** adds the variable source `ticket.cfdi_use`
(`VARIABLE_SOURCES.TICKET_CFDI_USE` / `RecipeSchemaV2.VariableSources.TicketCfdiUse`): the SAT
`c_UsoCFDI` code the account holder chose when uploading the ticket. Until now the choice had no
source, so no recipe could reference it: a recipe carried whatever use was selected while it was
recorded, the portal received that one for every user, and the ticket still recorded the use the
user had asked for. A user who chose `D01` for a medical expense got an invoice issued under the
recorded `S01` and a screen saying `D01`. With a source, a recipe renders the choice into the
portal's own `select` or `fill`, and the executor can record the use it actually sent.

The schema names the source exactly rather than opening a `ticket.*` namespace, so a misspelling
is `variable_source_unknown` at validation instead of a variable that resolves to nothing on a
worker. The variable catalogue gains `ticket_request_fields`, mirrored by `TICKET_REQUEST_FIELDS`
and `VariableCatalog.TicketRequestFields`: for each value supplied with a ticket, the `pattern` it
must match before it may reach a portal and the `default_value` the executor resolves when the
ticket carries none (`^[A-Z]{1,2}[0-9]{2}$` and `G03`). The pattern is the shape of the SAT's codes,
not their membership — which uses exist and which a tax regime may declare is validated by the
service that owns the upload. MINOR because it is additive: no existing document changes meaning
and no canonical hash moves. Two fixtures join the corpus, a recipe that binds the CFDI use to a
select and one whose `ticket.*` sources are not in the contract.

**2.6.0** lets a `select` action carry `options`: every choice the portal's `<select>` offered
when the step was recorded, as `{ "value", "label" }` pairs in the portal's order, at most
`SELECT_OPTIONS.MAX_COUNT` (`RecipeSchemaV2.SelectOptions.MaxCount`, 1000). A select step used to
say only which value to pick — `61` — and nothing about what the other choices were or what `61`
means, so a recipe that reads the branch off the ticket asked the vision model for a string it
could only guess: the ticket prints `CAMPUS`, the portal submits `61`. The options are context,
never an instruction — the executor still selects exactly `value` — and they let the Generator show
the model the portal's real choices and refuse an answer that is none of them. A value appears once
per list (`select-option-values-unique`), and `options` on any other verb is an `unknown_property`.
MINOR because it is additive: a document without `options` validates and hashes exactly as before.
Two fixtures join the corpus, a valid select with options and an invalid list.

**2.5.0** adds the variable catalogue: `schemas/variable-catalog.v1.json`, mirrored by
`VariableCatalog` (C#) and `variable-catalog.ts`, with the mirrors held against the artefact by
`scripts/verify-contract-parity.mjs`. It closes the parts of a variable's `source` that the schema
leaves open. The `variableSource` pattern bounds only the namespace, so `user.fiscal.rfk` and
`user.nombre` are valid documents that publish, reach a worker, resolve to nothing and fail the
ticket with `variable_missing` — for a typo three validation layers accepted. The catalogue closes
`user.*` as a set (every value the platform stores, each marked `bindable` or `stored_only`, and
`always` or `optional`), and closes the _vocabulary_ of `ticket.extracted.*` without closing its
membership: a recipe may ask the vision model for any field a portal needs, but only the catalogued
leaf names carry a normalizer, and that distinction decides whether an amount arrives as `1234.50`
or as `$ 1,234.50`. MINOR because it is additive: no existing document changes meaning and no
canonical hash moves.

**2.4.0** adds one error code, `ticket_portal_verdict_forbids_fail`
(`TICKET_PORTAL_VERDICT_FORBIDS_FAIL`), for defect A4 of the exposure-channel audit. Failing a
ticket is the only path that tells a user "we could not invoice this", and it checked nothing
about the portal: an administrator could close a ticket with `system_error` while an attempt of it
carried `duplicate_suspected` — nobody could establish whether a CFDI was emitted under the user's
RFC — or `cfdi_emitted_correct`, where the invoice exists and the exit is complete-by-verdict. The
API now refuses both with this code, and keeps answering `ticket_portal_verdict_required` when an
attempt reached the portal with no verdict at all, which is the same refusal requeue already gave.
MINOR because it is additive: no existing code changes meaning, and a consumer that does not know
it treats it as an unrecognised 409, exactly as `ApiErrorCodes.All` is meant to be used.

**2.3.1** makes the pilot and rejection vocabularies reachable from `/schema` and redefines the root
entry as `/schema` plus the canonicalizer. Nothing is added, renamed or removed from the contract —
PATCH — but 2.3.0 put `PILOT_CONSENT_CODE` and `PILOT_ABANDON_REASON` in the root only, so the
Modeler's pilot screens had no browser-safe way to reach them. The import they were forced into
pulled `node:crypto` into the renderer bundle and the window came up blank, with both repositories'
test suites green because both run in Node. `TICKET_REJECTION_REASON` had the same shape of problem
in `facturatix-web-app`, where the polyfill chain ends in `eval` and the app's CSP blocks it; that
client currently declares the codes literally, and can consume them once it moves to this version.
Composing the two entry points is what stops the pair from drifting again.

**2.3.0** ships the pilot channel vocabulary (analysis `ANALISIS-RECETAS-CANAL-DE-EXPOSICION.md`,
phase 1). It adds the fifth lifecycle state `RecipeVersionStatusValues.Piloting` /
`RECIPE_VERSION_STATUS.PILOTING` — a version the Generator executes only for the users enrolled in
the recipe's pilot audience, and which stale code filtering on `published` can never see — plus
`RecipeVersionStatusValues.All` in transition order (draft, piloting, published, deprecated,
archived). It adds two closed vocabularies the Modeler renders and the API validates:
`PilotConsentCodeValues` / `PILOT_CONSENT_CODE` (`internal_staff_v1`, `pilot_optin_v1`), the consent
a pilot membership is recorded under, and `PilotAbandonReasonValues` / `PILOT_ABANDON_REASON`
(`recipe_defect`, `portal_changed`, `superseded`, `audience_unavailable`, `cancelled`), the reason a
version is withdrawn from the pilot channel back to draft. And it adds eight error codes:
`version_not_piloting`, `pilot_already_running`, `pilot_audience_empty`, `pilot_member_exists`,
`pilot_member_ambiguous`, `pilot_member_not_found`, `promotion_blocked_no_decided_tickets` and
`promotion_blocked_unresolved_portal_attempts`. MINOR because everything is additive. Adding the
fifth state is deliberately red for the API's `StatusContractTests`, which pin the count at four:
that failure is the gate that keeps a lifecycle state from entering by accident, and the API change
that adopts 2.3.0 updates it in the same commit.

**2.2.0** adds the error code `version_state_changed` (`VERSION_STATE_CHANGED`), for defect P4 of
the same analysis: the API now guards every write to a recipe version with PostgreSQL's `xmin` as
an optimistic concurrency token, so two operations that read the same version and both try to move
it — a publish and a deprecation today, a promotion and a pilot abandonment once the channel exists
— can no longer both commit and leave a recipe with no executable version. The loser gets a `409`
with this code and nothing it wrote survives; the recovery is to reload the version and decide
again on what it is now. MINOR because of the new error code. `piloting` and the remaining
pilot-channel codes still ship with the mechanism, in a later MINOR.

**2.1.0** is the precondition release for the recipe exposure channel (analysis
`ANALISIS-RECETAS-CANAL-DE-EXPOSICION.md`, defects P1 and P2). It adds `ExecutionChannelValues`
(`general`, `pilot`) — the value the Generator writes into `TicketExecutionLogs.Channel` when it
resolves a version, and the API reads back; both consumers pin the literals with a mirror test.
It adds the error code `ticket_portal_verdict_required`: the API now refuses to requeue a ticket
while any of its attempts reached the merchant portal without a recorded verdict, because the only
alternative is a second CFDI for the same purchase. And it adds
`TicketRejectionReasonValues.InternalProcessingError` / `TICKET_REJECTION_REASON.INTERNAL_PROCESSING_ERROR`,
the first reason that does not blame the user: an administrator closing a ticket whose recipe
emitted a wrong CFDI had, until now, to pick a falsehood. MINOR because of the new error code; as
with 2.0.3, the new rejection reason is breaking for clients until they carry copy for it. The
`piloting` lifecycle state itself is not published yet — it ships with the mechanism, in the next
MINOR.

**2.0.3** adds `TicketRejectionReasonValues` (C#) and `TICKET_REJECTION_REASON` (TypeScript): the
closed set of reasons an administrator may assign when rejecting a ticket, which replaced the free
text a reviewer used to type. PATCH because it only adds constants — nothing existing changed, and
a document canonicalized under 2.0.2 hashes identically under 2.0.3. Note that adding a code here
is nonetheless a breaking act for a client: it needs user-facing copy in every locale before an
administrator can select it, which is what the consumers' tests assert.

**2.0.2** is documentation only: the consumer matrix above, and the reasoning behind why some
vocabularies are consumed directly and others mirrored with a test as the gate (plan task D7.1).
No schema, validator, canonicalizer, constant or fixture changed — a document canonicalized under
2.0.1 hashes identically under 2.0.2. It is published rather than left in the repository because
the README ships inside both packages, and the matrix is only useful to whoever is deciding how to
consume the contract.

**2.0.1** makes the TypeScript canonicalizer refuse a value with no JSON representation — a
function or a symbol — instead of serializing it as `null`. `JSON.stringify` omits such a key
entirely, so the old fallback produced a hash the API could never reproduce from the payload it
received, and the publication would have been rejected as corrupted in transit with nothing pointing
at the cause.

**2.0.0** introduces the recipe execution contract v2 and drops the `netstandard2.0` target. Both
consumers are `net10.0`, and targeting the framework directly is what lets the validator and the
canonicalizer use `System.Text.Json` without adding a dependency to a package whose entire purpose
is to be a dependency.
