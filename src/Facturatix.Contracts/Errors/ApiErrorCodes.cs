using System.Collections.Generic;

namespace Facturatix.Contracts.Errors;

/// <summary>
/// Machine-readable error codes returned by facturatix-api in
/// <c>ProblemDetails.extensions.code</c>.
/// <para>
/// Clients branch on these values, never on the HTTP status or the human message. The Modeler is
/// the reason this catalog exists: a bare <c>409</c> cannot distinguish "this slug is taken" from
/// "this version is already published", and guessing between them created a phantom v2 on every
/// first publication.
/// </para>
/// <para>
/// The values are part of the public contract. Adding one is a minor change; renaming or removing
/// one is a breaking change and requires a major version of this package.
/// </para>
/// </summary>
public static class ApiErrorCodes
{
    // ── Recipes ─────────────────────────────────────────────────────────────────────────────

    /// <summary>The recipe does not exist (by id or slug).</summary>
    public const string RecipeNotFound = "recipe_not_found";

    /// <summary>Another recipe already owns this slug. Recoverable: fetch it and add a version.</summary>
    public const string RecipeSlugConflict = "recipe_slug_conflict";

    /// <summary>Another recipe already covers this (tax id, invoice url) pair.</summary>
    public const string RecipeIdentityConflict = "recipe_identity_conflict";

    /// <summary>The requested version does not exist.</summary>
    public const string RecipeVersionNotFound = "recipe_version_not_found";

    /// <summary>
    /// Publish was attempted on a version that is not a draft. Not recoverable by retrying with a
    /// new version: the client state is inconsistent and must be surfaced to the operator.
    /// </summary>
    public const string VersionNotDraft = "version_not_draft";

    /// <summary>Deprecation was attempted on a version that is not published.</summary>
    public const string VersionNotPublished = "version_not_published";

    /// <summary>Archival was attempted on a version that is not deprecated.</summary>
    public const string VersionNotDeprecated = "version_not_deprecated";

    /// <summary>Rollback was attempted from a draft, which is already editable.</summary>
    public const string VersionIsDraft = "version_is_draft";

    /// <summary>The recipe is already active.</summary>
    public const string RecipeAlreadyActive = "recipe_already_active";

    /// <summary>The recipe is already inactive.</summary>
    public const string RecipeAlreadyInactive = "recipe_already_inactive";

    /// <summary>
    /// The version's row changed while the request was running: another operation published,
    /// deprecated, withdrew or deleted it in between. Nothing was written. Reload the version and
    /// decide again on what it is now.
    /// </summary>
    public const string VersionStateChanged = "version_state_changed";

    // ── Recipes: pilot channel ──────────────────────────────────────────────────────────────

    /// <summary>
    /// Promote or abandon was attempted on a version that is not <c>piloting</c>. Reload the
    /// version: it was promoted, abandoned or never sent to the pilot channel.
    /// </summary>
    public const string VersionNotPiloting = "version_not_piloting";

    /// <summary>
    /// The recipe already has a version in the pilot channel. Promote or abandon it first; a recipe
    /// carries at most one pilot at a time.
    /// </summary>
    public const string PilotAlreadyRunning = "pilot_already_running";

    /// <summary>
    /// The recipe has no active, unexpired pilot member, so nobody could ever receive the pilot
    /// version. Enroll at least one member before starting the pilot.
    /// </summary>
    public const string PilotAudienceEmpty = "pilot_audience_empty";

    /// <summary>The user already holds an active membership in this recipe's pilot.</summary>
    public const string PilotMemberExists = "pilot_member_exists";

    /// <summary>
    /// More than one account carries the given e-mail, so the enrolment cannot tell which user
    /// consented. Resolve the duplicate accounts before enrolling.
    /// </summary>
    public const string PilotMemberAmbiguous = "pilot_member_ambiguous";

    /// <summary>The pilot membership does not exist, or belongs to another recipe.</summary>
    public const string PilotMemberNotFound = "pilot_member_not_found";

    /// <summary>
    /// Promotion refused because no pilot ticket has reached a decision yet. Evidence, not time,
    /// is what a promotion rests on: at least one ticket must have completed or failed through
    /// the pilot channel.
    /// </summary>
    public const string PromotionBlockedNoDecidedTickets = "promotion_blocked_no_decided_tickets";

    /// <summary>
    /// Promotion refused because an attempt of this version reached the merchant portal and no
    /// administrator has recorded whether a CFDI came out of it. Record the verdicts first.
    /// </summary>
    public const string PromotionBlockedUnresolvedPortalAttempts =
        "promotion_blocked_unresolved_portal_attempts";

    /// <summary>
    /// The payload failed validation. <c>extensions.errors</c> carries the detail; for recipe
    /// payloads those details are <see cref="Recipes.RecipeSchemaV2.ValidationCodes"/> values.
    /// </summary>
    public const string ValidationFailed = "validation_failed";

    // ── Tickets ─────────────────────────────────────────────────────────────────────────────

    /// <summary>The ticket does not exist.</summary>
    public const string TicketNotFound = "ticket_not_found";

    /// <summary>The uploaded file is not a supported image type.</summary>
    public const string InvalidImageFormat = "invalid_image_format";

    /// <summary>The uploaded file exceeds the size limit.</summary>
    public const string ImageTooLarge = "image_too_large";

    /// <summary>The ticket image is not in storage.</summary>
    public const string TicketImageNotFound = "ticket_image_not_found";

    /// <summary>The caller does not own the requested resource.</summary>
    public const string NotOwner = "not_owner";

    /// <summary>The ticket left the pending state and can no longer be deleted.</summary>
    public const string TicketNotDeletable = "ticket_not_deletable";

    /// <summary>The account reached its plan limit for the current month.</summary>
    public const string QuotaExceeded = "quota_exceeded";

    /// <summary>
    /// The account cannot be invoiced yet: it has no fiscal data, or its fiscal data carries no
    /// e-mail for the merchant to send the invoice to. The upload was refused before anything was
    /// stored, so it does not count against the plan.
    /// </summary>
    /// <remarks>
    /// One code for both cases on purpose. The recovery is the same — complete the fiscal profile
    /// and upload again — and a client that wants to say which part is missing already holds the
    /// profile it would send the user to.
    /// </remarks>
    public const string FiscalDataRequired = "fiscal_data_required";

    /// <summary>
    /// The CFDI use asked for a ticket is one the account's tax regime cannot declare. The portal
    /// would not offer it and the ticket would stop after the purchase was claimed, so the upload
    /// was refused before anything was stored and does not count against the plan. The recovery is
    /// to pick a use from the list the regime allows.
    /// </summary>
    public const string CfdiUseNotAllowedForRegime = "cfdi_use_not_allowed_for_regime";

    /// <summary>No screenshot exists for that step index.</summary>
    public const string StepScreenshotNotFound = "step_screenshot_not_found";

    /// <summary>The terminal confirmation capture is not available yet.</summary>
    public const string ConfirmationNotFound = "confirmation_not_found";

    /// <summary>An admin action requires the ticket to be flagged for review.</summary>
    public const string TicketNotUnderReview = "ticket_not_under_review";

    /// <summary>The ticket already has an execution log; requeuing risks a duplicate invoice.</summary>
    public const string TicketAlreadyInvoiced = "ticket_already_invoiced";

    /// <summary>
    /// An attempt of the ticket reached the merchant portal and no administrator has recorded
    /// whether a CFDI came out of it. Requeuing before that verdict risks a duplicate invoice, so
    /// the API refuses until <c>POST .../attempts/{attempt}/portal-verdict</c> has been called.
    /// </summary>
    public const string TicketPortalVerdictRequired = "ticket_portal_verdict_required";

    /// <summary>
    /// An attempt of the ticket carries a portal verdict under which the ticket must not be told
    /// to the user as a failure. Two cases reach this code, and the ticket's own attempt list says
    /// which: <c>duplicate_suspected</c>, where nobody could establish whether a CFDI exists, so
    /// there is no honest thing to tell the user until a conclusive verdict replaces it; and
    /// <c>cfdi_emitted_correct</c>, where the invoice exists and the exit is
    /// <c>POST .../complete-by-verdict</c>, not a failure.
    /// </summary>
    public const string TicketPortalVerdictForbidsFail = "ticket_portal_verdict_forbids_fail";

    // ── Users ───────────────────────────────────────────────────────────────────────────────

    /// <summary>The user does not exist.</summary>
    public const string UserNotFound = "user_not_found";

    /// <summary>The submitted name is outside the accepted length.</summary>
    public const string InvalidName = "invalid_name";

    /// <summary>The profile photo is not in storage.</summary>
    public const string PhotoNotFound = "photo_not_found";

    // ── Releases ────────────────────────────────────────────────────────────────────────────

    /// <summary>Unknown application name in the update feed.</summary>
    public const string InvalidAppName = "invalid_app_name";

    /// <summary>Unknown platform identifier in the update feed.</summary>
    public const string InvalidPlatform = "invalid_platform";

    /// <summary>That release version already exists for the app and platform.</summary>
    public const string ReleaseVersionExists = "release_version_exists";

    /// <summary>No release exists for the requested app and platform.</summary>
    public const string ReleaseNotFound = "release_not_found";

    /// <summary>The client already runs the latest version.</summary>
    public const string NoUpdateAvailable = "no_update_available";

    // ── Idempotency ─────────────────────────────────────────────────────────────────────────

    /// <summary>The key was already used with a different payload.</summary>
    public const string IdempotencyKeyReuse = "idempotency_key_reuse";

    /// <summary>Another request holding the same key is still running. Retry shortly.</summary>
    public const string IdempotencyInProgress = "idempotency_in_progress";

    /// <summary>The mutating request did not carry an <c>X-Idempotency-Key</c> header.</summary>
    public const string IdempotencyKeyMissing = "idempotency_key_missing";

    /// <summary>The <c>X-Idempotency-Key</c> header is not a UUID.</summary>
    public const string IdempotencyKeyInvalid = "idempotency_key_invalid";

    /// <summary>The cached response for that key could not be replayed.</summary>
    public const string IdempotencyReplayFailed = "idempotency_replay_failed";

    // ── Transport-level ─────────────────────────────────────────────────────────────────────

    /// <summary>Authentication is missing or the token is not valid.</summary>
    public const string Unauthorized = "unauthorized";

    /// <summary>Authenticated, but the role does not allow the operation.</summary>
    public const string Forbidden = "forbidden";

    /// <summary>An unexpected server-side failure. Never carries diagnostic detail.</summary>
    public const string InternalError = "internal_error";

    /// <summary>Every code in the catalog. Consumers use it to reject unknown codes explicitly.</summary>
    public static readonly IReadOnlyList<string> All = new[]
    {
        RecipeNotFound, RecipeSlugConflict, RecipeIdentityConflict, RecipeVersionNotFound,
        VersionNotDraft, VersionNotPublished, VersionNotDeprecated, VersionIsDraft,
        RecipeAlreadyActive, RecipeAlreadyInactive, VersionStateChanged, ValidationFailed,
        VersionNotPiloting, PilotAlreadyRunning, PilotAudienceEmpty, PilotMemberExists,
        PilotMemberAmbiguous, PilotMemberNotFound, PromotionBlockedNoDecidedTickets,
        PromotionBlockedUnresolvedPortalAttempts,
        TicketNotFound, InvalidImageFormat, ImageTooLarge, TicketImageNotFound, NotOwner,
        TicketNotDeletable, QuotaExceeded, FiscalDataRequired, CfdiUseNotAllowedForRegime,
        StepScreenshotNotFound,
        ConfirmationNotFound,
        TicketNotUnderReview, TicketAlreadyInvoiced, TicketPortalVerdictRequired,
        TicketPortalVerdictForbidsFail,
        UserNotFound, InvalidName, PhotoNotFound,
        InvalidAppName, InvalidPlatform, ReleaseVersionExists, ReleaseNotFound, NoUpdateAvailable,
        IdempotencyKeyReuse, IdempotencyInProgress, IdempotencyKeyMissing, IdempotencyKeyInvalid,
        IdempotencyReplayFailed,
        Unauthorized, Forbidden, InternalError
    };

    /// <summary>
    /// Detail markers that accompany <see cref="ValidationFailed"/> for recipe payloads, so the
    /// Modeler can tell a transport corruption from a contract violation.
    /// </summary>
    public static class ValidationDetails
    {
        /// <summary>The client hash and the server hash of the canonical payload differ.</summary>
        public const string HashMismatch = "hash_mismatch";

        /// <summary>The body's schema version disagrees with the one inside the payload.</summary>
        public const string SchemaVersionMismatch = "schema_version_mismatch";

        /// <summary>The payload failed the v2 contract.</summary>
        public const string SchemaInvalid = "schema_invalid";
    }
}
