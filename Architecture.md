```markdown
# Visual Regression Service — Architecture Specification

## 1. Purpose

`visual-regression-service` is a manually driven visual-validation platform for QA and UI regression analysis.

The application accepts uploaded screenshots and supports two primary workflows:

1. **Current Sprint** — validate a new feature/page from a single screenshot.
2. **Regression** — compare a baseline screenshot with a current screenshot.

The system must use deterministic image-processing libraries for pixel-level comparison and configurable multimodal LLM providers for semantic UI/text analysis and report interpretation.

The implementation must be **API-first**. Backend APIs and tests must be completed before frontend UI/UX implementation begins.

---

## 2. Workspace

```text
visual-regression-service/
```

Recommended high-level structure:

```text
visual-regression-service/
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   │   ├── comparison/
│   │   │   ├── providers/
│   │   │   ├── reporting/
│   │   │   └── scoring/
│   │   ├── schemas/
│   │   ├── types/
│   │   ├── utils/
│   │   └── app.ts
│   └── tests/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── theme/
│   │   ├── types/
│   │   └── utils/
│   └── tests/
│
├── reports/
├── temp/
├── .env.example
├── README.md
└── Architecture.md
```

---

## 3. Technology Stack

### Frontend

- React.js
- TypeScript
- Centralized CSS variables for theming
- Chart library capable of pie-chart data labels and accessible legends

### Backend

- Node.js
- Express
- TypeScript
- Multer for multipart image upload
- Zod or equivalent schema-validation library
- UUID for comparison/report IDs

### Deterministic image comparison

- Resemble.js — pixel-by-pixel comparison
- Canvas — image processing, highlight regions, and generated diff images

### Vision / semantic analysis

Provider and model must be configurable through environment variables.

Default provider strategy:

```text
Primary   -> Gemini
Fallback  -> OpenAI
```

Suggested development defaults:

```text
Primary model   -> configured Gemini Flash model
Fallback model  -> gpt-5.4-nano
```

No model identifier may be hardcoded in application logic.

### Reporting / severity interpretation model

Reporting must use its own configurable provider/model configuration.

It may use Gemini or OpenAI, but the implementation must support configuring a model different from the vision-comparison model.

The reporting provider must **not** be hardcoded to Groq.

---

# 4. Core Architectural Principles

## 4.1 Manual-entry only

The application accepts images uploaded manually by the user.

Out of scope:

- Playwright
- Selenium
- browser automation
- screenshot capture agents
- URL crawling
- automatic navigation

The service begins from uploaded image files.

---

## 4.2 API-first implementation

Implementation order is mandatory:

```text
Backend API
    ↓
Automated API tests
    ↓
Frontend integration
    ↓
UI/UX refinement
```

Do not begin frontend implementation until the backend phase has been reviewed and approved.

---

## 4.3 Deterministic pixel analysis

Pixel comparison must always use Resemble.js/Canvas or another explicitly approved deterministic image-processing library.

An LLM must never be used to calculate:

- changed-pixel count
- mismatch percentage
- exact image dimensions
- raw pixel similarity
- diff-image generation

LLMs may explain or classify deterministic findings, but they must not replace the deterministic pixel engine.

---

## 4.4 Provider abstraction

Business logic must depend on interfaces, not vendor SDKs.

Conceptual design:

```text
VisionProvider
    ├── GeminiVisionProvider
    └── OpenAIVisionProvider

ReportingProvider
    ├── GeminiReportingProvider
    └── OpenAIReportingProvider
```

The comparison orchestrator must not contain direct Gemini/OpenAI SDK calls.

---

## 4.5 Canonical normalized result

Every validation flow must produce a normalized internal result before report rendering.

```text
Validation engines
       ↓
NormalizedComparisonResult
       ↓
ReportService
   ├── HTML
   ├── PDF
   └── JSON
```

HTML, PDF, and JSON reports must all be generated from the same normalized data.

---

# 5. Top-Level Product Flows

The application has exactly two primary user paths.

```text
Visual Regression Service
        │
        ├── Current Sprint
        │      └── New Feature / Page
        │
        └── Regression
               └── Existing Feature / Page
```

All top-level menu visibility must be configurable through environment configuration.

---

# 6. Current Sprint — New Feature/Page

## 6.1 Input

One screenshot only.

```text
currentImage
```

There is no baseline image.

Therefore pixel regression is not applicable.

---

## 6.2 Processing

```text
Current screenshot
       ↓
Upload validation
       ↓
Image normalization
       ↓
Vision Provider Router
       ↓
Primary: Gemini
       │
       ├── success -> normalized findings
       │
       └── retryable failure
                ↓
          OpenAI fallback
                ↓
       normalized findings
       ↓
Scoring Service
       ↓
Reporting Analysis
       ↓
NormalizedComparisonResult
       ↓
HTML / PDF / JSON
```

---

## 6.3 Validation checklist

The vision model should analyze the screenshot for:

- layout consistency
- alignment
- text readability
- typography consistency
- spacing
- color consistency
- clipping
- overflow
- overlapping controls
- inconsistent visual hierarchy
- suspicious empty regions
- broken responsive layout
- inaccessible or low-contrast content
- missing expected UI affordances when inferable from the visible context
- unexpected/duplicate UI elements when inferable from the visible context

### Important limitation

Because there is no baseline or design specification, the model cannot definitively determine that an element is "missing" or "extra" compared with an expected design.

For New Feature/Page analysis, such findings must therefore be labeled as:

```text
heuristic / suspected
```

and never reported as deterministic baseline differences.

---

# 7. Regression — Existing Feature/Page

## 7.1 Input

Two screenshots:

```text
baselineImage
currentImage
```

The user selects one of three regression sub-modes:

```text
pixel
text
hybrid
```

All modes must be toggleable through configuration.

---

# 8. Regression Sub-Mode: Pixel

## 8.1 Purpose

Determine exact visual changes between baseline and current screenshots.

## 8.2 Flow

```text
Baseline image
Current image
     ↓
Image normalization
     ↓
Resemble.js
     ↓
Pixel metrics
     ↓
Canvas
     ↓
Highlighted regions + diff image
     ↓
PixelComparisonResult
     ↓
Scoring Service
     ↓
NormalizedComparisonResult
```

## 8.3 Output

At minimum:

- mismatch percentage
- similarity percentage
- changed-pixel information when available
- image dimensions
- diff-image URL
- deterministic pass/fail evaluation using configured thresholds

No LLM call is required for the comparison itself.

The reporting model may optionally interpret the deterministic result if enabled.

---

# 9. Regression Sub-Mode: Text

## 9.1 Purpose

Compare visible textual content and related semantic/layout context between baseline and current screenshots.

## 9.2 Flow

```text
Baseline image
Current image
       ↓
Vision Provider Router
       ↓
Gemini primary
       │
       └── retryable failure -> OpenAI fallback
       ↓
Structured text extraction
       ↓
Normalized extracted text
       ↓
Text-diff engine
       ↓
Semantic finding classification
       ↓
TextComparisonResult
```

The text-diff result should distinguish:

- added text
- removed text
- changed text
- moved/repositioned labels when inferable
- capitalization differences
- numeric-value differences
- formatting-related text changes

Where possible, exact textual differences should be determined deterministically after extraction rather than asking the LLM to invent a similarity score.

---

# 10. Regression Sub-Mode: Hybrid

## 10.1 Definition

Hybrid means:

```text
Deterministic pixel comparison
            +
Vision/text semantic comparison
```

It combines measurement with interpretation.

## 10.2 Flow

```text
                    Regression request
                           │
             ┌─────────────┴─────────────┐
             ▼                           ▼
      Pixel pipeline               Text/Vision pipeline
             │                           │
     Resemble.js + Canvas          Gemini primary
             │                           │
             │                    fallback OpenAI
             │                           │
             ▼                           ▼
       PixelResult                 Text/VisionResult
             │                           │
             └─────────────┬─────────────┘
                           ▼
                    Result Aggregator
                           ↓
                     Scoring Service
                           ↓
                    Reporting Service
                           ↓
                 HTML / PDF / JSON
```

## 10.3 Scoring rule

Do not use an arbitrary hardcoded formula such as:

```text
50% pixel + 50% AI
```

Weights must be configuration-driven.

Keep component scores visible independently:

```text
pixelSimilarity
textSimilarity
semanticSeverity
```

An optional overall score may be generated by the Scoring Service using configurable weights.

---

# 11. Vision Provider Fallback Strategy

Default routing:

```text
Gemini -> OpenAI fallback
```

Fallback must happen only for retryable/provider failures.

`VISION_TIMEOUT_MS` is the maximum duration of each individual provider attempt.
`VISION_MAX_RETRIES` is the number of additional primary-provider attempts after the
initial attempt; for example, `VISION_MAX_RETRIES=1` permits two primary attempts in
total. Only retryable failures are retried. After the primary provider exhausts its
configured retries, an enabled fallback provider receives one final attempt. Provider
SDK retries must be disabled so this application-level policy remains deterministic.

Each timed attempt must cancel the local SDK request with an `AbortSignal`. A timeout is
a retryable provider failure. Authentication/authorization failures are non-retryable.
Malformed provider output is retryable and may trigger fallback only after the primary
retry policy has been exhausted.

Examples:

- timeout
- HTTP 429
- HTTP 500
- HTTP 502
- HTTP 503
- temporary provider outage
- malformed provider response after configured retry policy

Do not fallback for application/input validation failures such as:

- unsupported file type
- invalid image
- missing baseline
- missing current image
- invalid sub-mode
- request-size violation
- malformed client request

Provider metadata must be captured in the result:

```json
{
  "requestedProvider": "gemini",
  "usedProvider": "openai",
  "fallbackUsed": true
}
```

Do not expose API keys or sensitive provider errors to the client.

The configuration response must expose a client-safe `comparisonRequestTimeoutMs` value
calculated from the complete provider execution budget plus response-processing overhead.
Vision-backed frontend requests must use this value instead of a shorter hardcoded timeout.
Pixel-only comparison timeout behavior remains independent of the vision budget.

---

# 12. Reporting Model

The reporting step is logically separate from vision comparison.

Responsibilities:

- normalize finding wording
- classify severity
- summarize findings
- produce report summary
- optionally validate or explain scoring outcomes

It must consume normalized comparison data rather than re-running the full image-comparison workflow.

The reporting model configuration must use separate environment variables, for example:

```env
REPORT_PROVIDER=gemini
REPORT_MODEL=<configured-model>
```

The implementation must support requiring:

```text
REPORT_MODEL != VISION_PRIMARY_MODEL
```

through configuration if desired.

---

# 13. Configurable Scoring Engine

A dedicated scoring service must convert findings into consistent numeric and severity results.

## 13.1 Severity levels

Default:

```text
critical
high
medium
low
info
```

These levels must be configurable.

## 13.2 Example configurable weights

```env
SCORE_WEIGHT_CRITICAL=20
SCORE_WEIGHT_HIGH=10
SCORE_WEIGHT_MEDIUM=5
SCORE_WEIGHT_LOW=2
SCORE_WEIGHT_INFO=0
```

## 13.3 Thresholds

Examples:

```env
PIXEL_PASS_THRESHOLD=98
TEXT_PASS_THRESHOLD=95
OVERALL_PASS_THRESHOLD=90
```

Threshold names and defaults may evolve, but no threshold may be embedded as an unexplained literal inside business logic.

## 13.4 Output

Example:

```json
{
  "score": {
    "overall": 87,
    "pixelSimilarity": 96.4,
    "textSimilarity": 92.0
  },
  "severitySummary": {
    "critical": 0,
    "high": 1,
    "medium": 2,
    "low": 3,
    "info": 1
  },
  "status": "failed"
}
```

---

# 14. REST API

Base URL:

```text
http://localhost:4000/api/v1
```

## 14.1 Health

```http
GET /api/v1/health
```

Purpose:

- process liveness
- application version
- environment

Do not expose secrets.

---

## 14.2 Configuration

```http
GET /api/v1/config/modes
```

Returns client-safe configuration such as:

- enabled top-level workflows
- enabled regression sub-modes
- supported report formats
- enabled theme modes
- maximum file size
- allowed image MIME types
- user-visible thresholds
- activity-log availability, maximum retained records, and retention days
- calculated vision comparison request timeout budget
- client-safe primary vision provider and model identifiers

The activity-log portion of the response must use this shape:

```json
{
  "activityLog": {
    "enabled": true,
    "maxRecords": 10,
    "retentionDays": 7
  },
  "visionProvider": {
    "provider": "gemini",
    "model": "<configured-primary-model>"
  },
  "comparisonRequestTimeoutMs": 100000
}
```

`comparisonRequestTimeoutMs` is calculated as the timeout for the initial primary attempt,
all configured primary retries, one enabled fallback attempt, and 10 seconds of safe
response-processing overhead. It does not expose provider credentials.

`visionProvider` exposes only the configured primary provider identifier and model name so
the frontend can explain enabled vision-backed modes before submission. It must not contain
API keys, provider request options, prompts, or fallback credentials.

Do not return API keys or other secret provider configuration.

---

## 14.3 Regression comparison

```http
POST /api/v1/comparisons/regression
```

Content type:

```text
multipart/form-data
```

Fields:

```text
baselineImage
currentImage
subMode=pixel|text|hybrid
reportFormat=html|pdf|json
```

---

## 14.4 New-feature validation

```http
POST /api/v1/comparisons/new-feature
```

Fields:

```text
currentImage
reportFormat=html|pdf|json
```

---

## 14.5 Diff image

```http
GET /api/v1/reports/:comparisonId/diff-image
```

Available only when deterministic pixel comparison produced a diff image.

---

## 14.6 Report download

```http
GET /api/v1/reports/:comparisonId/download?format=html
GET /api/v1/reports/:comparisonId/download?format=pdf
GET /api/v1/reports/:comparisonId/download?format=json
```

Use one REST resource with a format query parameter rather than maintaining three duplicated endpoints.

---

## 14.7 User activity logs

```http
GET /api/v1/activity-logs
```

Returns retained activity records in reverse chronological order. `comparisonId` performs a
trimmed, case-insensitive partial match; the remaining optional filters use exact matching:

```text
comparisonId
status=succeeded|failed
provider
subMode=pixel|text|hybrid
```

The activity-log endpoint must not create an activity record itself.

---

# 15. Standard API Envelope

Success:

```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "...",
    "timestamp": "..."
  }
}
```

Failure:

```json
{
  "success": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "...",
    "details": []
  },
  "meta": {
    "requestId": "...",
    "timestamp": "..."
  }
}
```

Use appropriate HTTP status codes.

Example categories:

```text
400 INVALID_REQUEST
413 FILE_TOO_LARGE
415 UNSUPPORTED_MEDIA_TYPE
422 COMPARISON_VALIDATION_FAILED
429 RATE_LIMITED
502 VISION_PROVIDER_ERROR
503 SERVICE_UNAVAILABLE
500 INTERNAL_SERVER_ERROR
```

---

# 16. Normalized Comparison Result

All validation modes must converge on a common structure.

For vision-backed Current Sprint, Text, and Hybrid results, `providerMetadata.visionModel`
must identify the model actually used for that result. `visionUsedProvider` and
`visionFallbackUsed` must likewise describe actual execution rather than only configured
defaults. Pixel-only results do not require vision-provider metadata.

Example:

```json
{
  "comparisonId": "rg-...",
  "workflow": "regression",
  "subMode": "hybrid",
  "status": "failed",
  "score": {
    "overall": 87,
    "pixelSimilarity": 96.4,
    "textSimilarity": 92
  },
  "findings": [
    {
      "id": "F-001",
      "category": "layout",
      "severity": "high",
      "source": "vision",
      "description": "Submit button position differs from baseline.",
      "confidence": 0.91
    }
  ],
  "pixelDiff": {
    "mismatchPercentage": 3.6,
    "diffImageUrl": "/api/v1/reports/rg-.../diff-image"
  },
  "providerMetadata": {
    "visionRequestedProvider": "gemini",
    "visionUsedProvider": "gemini",
    "visionFallbackUsed": false,
    "visionModel": "<configured>",
    "reportProvider": "openai",
    "reportModel": "<configured>"
  },
  "thresholds": {},
  "createdAt": "2026-08-19T18:00:00.000Z"
}
```

---

# 17. Report Requirements

All validation types must support:

```text
HTML
PDF
JSON
```

## 17.1 HTML report

Must include:

- report metadata
- validation workflow
- regression sub-mode when applicable
- timestamp
- baseline/current images when applicable
- current image for New Feature/Page
- overall score
- component scores
- pass/fail result
- severity summary
- findings table
- configured thresholds
- provider/model metadata
- pixel-diff image when available
- pie chart showing severity distribution
- data labels directly on pie-chart segments
- severity legend aligned to the right of the pie chart

HTML must be downloadable as a standalone report.

---

## 17.2 PDF report

PDF must use the exact same normalized report data used for HTML.

It must include:

- scores
- findings
- screenshots
- diff image when applicable
- tables
- pie-chart data labels
- right-aligned severity legend
- provider/model metadata
- thresholds
- timestamps

Do not independently recompute comparison results while producing PDF.

---

## 17.3 JSON report

JSON must expose the normalized machine-readable report data.

It is intended for:

- automation
- debugging
- downstream integration
- comparison auditing

---

# 18. Environment Configuration

All operational selections must be environment-driven.

Suggested `.env` categories:

```env
# Application
PORT=4000
NODE_ENV=development
API_VERSION=v1

# Feature toggles
ENABLE_CURRENT_SPRINT=true
ENABLE_REGRESSION=true
ENABLE_PIXEL_MODE=true
ENABLE_TEXT_MODE=true
ENABLE_HYBRID_MODE=true

# Report formats
ENABLE_HTML_REPORT=true
ENABLE_PDF_REPORT=true
ENABLE_JSON_REPORT=true

# Vision routing
VISION_PRIMARY_PROVIDER=gemini
VISION_PRIMARY_MODEL=<gemini-model>
VISION_FALLBACK_PROVIDER=openai
VISION_FALLBACK_MODEL=gpt-5.4-nano

GEMINI_API_KEY=
OPENAI_API_KEY=

# Reporting model
REPORT_PROVIDER=gemini
REPORT_MODEL=<report-model>
REQUIRE_DISTINCT_REPORT_MODEL=true

# Provider behavior
VISION_TIMEOUT_MS=30000
VISION_MAX_RETRIES=1
ENABLE_VISION_FALLBACK=true

# Upload
MAX_IMAGE_SIZE_MB=10
ALLOWED_IMAGE_TYPES=image/png,image/jpeg

# Pixel thresholds
PIXEL_PASS_THRESHOLD=98

# Scoring
SCORE_WEIGHT_CRITICAL=20
SCORE_WEIGHT_HIGH=10
SCORE_WEIGHT_MEDIUM=5
SCORE_WEIGHT_LOW=2
SCORE_WEIGHT_INFO=0
OVERALL_PASS_THRESHOLD=90

# Theme
ENABLE_THEME_LIGHT=true
ENABLE_THEME_DARK=true
ENABLE_THEME_SYSTEM=true
DEFAULT_THEME=system

# Logging and user activity audit trail
LOG_LEVEL=info
ACTIVITY_LOG_ENABLED=true
ACTIVITY_LOG_MAX_RECORDS=10
ACTIVITY_LOG_RETENTION_DAYS=7
```

Application startup must validate configuration and fail fast when required variables are missing or inconsistent.

When activity logging is enabled, records older than `ACTIVITY_LOG_RETENTION_DAYS` must be
removed before enforcing `ACTIVITY_LOG_MAX_RECORDS`. Activity storage remains in-memory.

---

# 19. Frontend Requirements

Frontend implementation begins only after backend approval.

## 19.1 Application shell, dashboard, and navigation

```text
Current Sprint
Regression
```

Visibility comes from `/api/v1/config/modes`.

Do not duplicate backend configuration rules in the frontend.

The persistent application shell must include:

- application name/logo that returns to the dashboard
- configuration-driven Current Sprint and Regression navigation
- configurable Light, Dark, and System theme selector
- the exact label `Service Status` with Checking, Healthy, and Unavailable states
- an icon-only Activity Log entry with a tooltip and accessible name

On desktop, the shell uses a persistent 220–240px left sidebar for branding, Dashboard,
configuration-driven workflow navigation, the icon-only Activity Log entry, and the theme
selector at the bottom. A compact top utility bar contains service status and the application
version. The main workspace uses the remaining width and adapts for tablet and mobile screens.
The interface uses restrained neutral surfaces, subtle borders, 8–12px radii, an 8px spacing
scale, one primary accent, and no gradients or decorative illustrations. Roboto Mono is the
primary UI font for both interface text and code-like values, loaded at weights 400 and 700
with a monospace fallback.

Health is checked on initial load and by explicit user refresh. Do not add background polling.

The dashboard must include workflow entry cards and Recent Comparisons. Recent Comparisons
is session-local and stores safe metadata in `sessionStorage`; it is not a persistent backend
history feature. Do not persist images, prompts, credentials, authorization headers, or full
API responses. Recent entries cannot reconstruct image artifacts after navigation or refresh.
Its columns are Comparison ID, Workflow, Result, Score, Engine, Created, and Actions. Scores
must be human-readable and must not expose internal property names. Pixel entries identify
Resemble.js; vision entries show a provider icon and formatted provider name; fallback is a
small secondary badge rather than part of a raw provider string. Do not offer an action that
implies a session record can reconstruct an unavailable result or artifact.

---

## 19.2 Current Sprint screen

Required controls:

- single screenshot uploader
- image preview
- report format selection
- Run Validation button
- loading state
- error state
- results view
- Download HTML button when enabled
- Download PDF button when enabled
- Download JSON button when enabled

Vision findings must not be presented as deterministic evidence. Missing/extra categories,
when returned, must be explicitly labeled as heuristic analysis.

---

## 19.3 Regression screen

Required controls:

- baseline uploader
- current-image uploader
- side-by-side preview
- sub-mode selection
  - pixel
  - text
  - hybrid
- report format selection
- Run Comparison button
- loading state
- results view
- diff-image view where available
- report download actions

Each enabled sub-mode must identify its configured analysis source in the selector:

- Pixel: `Resemble.js`
- Text: configured primary vision provider and model
- Hybrid: `Resemble.js` plus the configured primary vision provider and model

The selector describes configured execution. Actual provider/model and fallback provenance
must continue to come from the completed comparison result.

Pixel, Text, and Hybrid choices and their availability come from `/api/v1/config/modes`.
Descriptions must distinguish deterministic pixel comparison from vision analysis.

---

## 19.4 Upload behavior

All screenshot upload controls must support:

- drag-and-drop and file-picker selection
- preview, remove, and replace
- validation against API-provided MIME types and maximum file size
- accessible labels and validation messages
- object URL cleanup when a file is replaced or a component is unmounted

---

## 19.5 Results and provider provenance

Results must share a normalized presentation for status, score, severity, findings,
thresholds, comparison ID, and timestamp.

Provenance rules:

- Pixel displays `Engine: Resemble.js` and no LLM branding.
- Text displays the provider icon and actual provider/model returned by the API.
- A fallback result displays `Fallback from <requested provider>`.
- Hybrid separates Pixel Evidence from AI Analysis and identifies each source.
- Unknown provider identifiers use a generic icon; model names must not be hardcoded.
- Missing optional metadata renders a safe empty state rather than a fabricated value.

---

## 19.6 Diff-image view

Eligible Pixel and Hybrid results must present Baseline, Current, and Diff panels. Baseline
and Current use the active local upload previews; Diff comes from the diff-image endpoint.
Text-only and Current Sprint results must not request a diff. A missing diff must render an
unavailable state instead of a broken image.

---

## 19.7 Report downloads

HTML, PDF, and JSON controls are configuration-driven. Each format must maintain independent
default, loading, disabled, success, and error behavior. Temporary download object URLs must
be revoked after use. Download failures must not discard the current comparison result.

---

## 19.8 User activity-log view

The Activity Log icon opens a dedicated full-width in-application view. When activity logging
is disabled, the view displays exactly `Activity Log Not Enabled` and does not fetch records.

When enabled, the view must provide:

- newest-first records
- columns for time, request ID, comparison ID, workflow/mode, sub-mode, provider, fallback,
  status, and duration
- expandable safe details for file names, HTTP status, and error code when supplied
- optional comparison ID, status, provider, and sub-mode filters sent to the API
- explicit manual refresh and no polling
- distinct loading, empty, validation, backend, network, timeout, and disabled states

Reading activity records must not create another activity record.

---

## 19.9 API-client and screen-state requirements

The frontend must use a central typed API client with runtime validation at API boundaries.
It must distinguish HTTP validation failures, backend failures, network failures, timeouts,
and invalid responses while retaining the backend request ID for troubleshooting.

Every API-driven screen must implement the states applicable to it: initial, loading,
success, empty, validation error, backend error, network error, timeout, and disabled.

---

# 20. Theme System

Supported themes:

```text
Light
Dark
System Default
```

Requirements:

- theme selector must be configurable
- persist user selection in `localStorage`
- use centralized CSS custom properties
- apply theme before first React paint where possible to prevent flashing
- System Default must follow `prefers-color-scheme`
- theme must cover all screens/components
- maintain accessible contrast
- charts must remain readable in every theme
- focus, hover, disabled, error, and loading states must work across themes

Theme is strictly a presentation concern.

It must not affect:

- uploaded image bytes
- pixel comparison
- LLM requests
- scoring
- thresholds
- findings
- normalized report data

---

# 21. PDF Download UX

The frontend PDF button must support:

```text
idle
loading
success
error
disabled
```

Example behavior:

```text
Download PDF
     ↓ click
Generating…
     ↓
download
```

Disable repeated clicks while the download is in progress.

Display a user-readable error without exposing internal stack traces.

---

# 22. Security and Operational Requirements

At minimum:

- MIME type validation
- file-extension validation
- configurable file-size limits
- request IDs
- secure temporary-file naming
- temporary-file cleanup / TTL
- no API keys in logs or responses
- CORS configuration via environment
- security headers
- Express `x-powered-by` disabled
- structured logging
- structured JSON service logs to stdout with configurable debug/info/warn/error levels
- request-ID correlation and redaction of API keys, authorization headers, image bytes, complete prompts, and raw provider responses from service logs
- an in-memory user activity audit trail behind an `ActivityLogRepository` abstraction;
  activity logging is disabled without retaining records when `ACTIVITY_LOG_ENABLED=false`,
  removes records older than `ACTIVITY_LOG_RETENTION_DAYS` before enforcing the latest
  `ACTIVITY_LOG_MAX_RECORDS` limit, and never stores sensitive request/provider content
- provider timeout handling
- sanitized provider errors

Do not persist uploaded screenshots indefinitely unless explicitly configured.

---

# 23. Testing Strategy

## Backend

Automated tests must cover:

- health endpoint
- config endpoint
- missing uploads
- unsupported MIME types
- oversized files
- invalid sub-modes
- disabled modes
- pixel comparison success
- text comparison success
- hybrid comparison success
- Gemini success
- Gemini retryable failure -&gt; OpenAI fallback
- non-retryable error -&gt; no fallback
- scoring thresholds
- HTML generation
- PDF generation
- JSON generation
- report download
- invalid comparison ID
- diff-image availability
- service-log request correlation and sensitive-data redaction
- activity-log disabled behavior, age-first and bounded retention, reverse ordering, filtering,
  and safe-field-only storage
- config response activity-log availability and retention metadata
- actual provider/model metadata on vision-backed comparison responses

Provider integrations should be mockable.

## Frontend

Tests should cover:

- runtime validation of configuration and comparison responses
- API error classification for 4xx, 5xx, network, timeout, malformed JSON, and invalid shapes
- configuration-driven menus, modes, report formats, themes, and disabled features
- Service Status Checking, Healthy, and Unavailable states
- upload selection, drag-and-drop, preview, replacement, removal, type, and size validation
- Current Sprint and Regression loading, success, error, retry, and duplicate-submit behavior
- session-local Recent Comparisons ordering, safe-field-only storage, and empty state
- Pixel, Text, fallback, and Hybrid provenance rendering
- diff-image loading, unavailable, error, retry, and object URL cleanup
- independent HTML, PDF, and JSON download states
- activity disabled behavior, manual refresh, newest-first rendering, filters, and empty state
- theme persistence and System Default behavior
- keyboard access, accessible names, focus behavior, responsive layouts, and safe status announcements

---

# 24. Implementation Phases

The existing backend comparison, scoring, reporting, service logging, and activity-log
foundations are the baseline for the following work. The coding agent must implement only
one phase at a time and request explicit approval after every phase.

After each phase, report what was built, files changed, APIs/components implemented, how to
run and test it, known limitations, and whether every phase acceptance criterion passed.

## Phase 0 — Architecture alignment

- Add the approved frontend requirements and missing client-safe contracts to this document.
- Do not modify backend or frontend code.

Acceptance: requirements and prerequisites are explicit, with no unrelated features added.

Stop and request approval.

---

## Phase 1 — Backend contract prerequisites

- Expose activity-log enabled, maximum-record, and retention-day values from configuration.
- Add `ACTIVITY_LOG_RETENTION_DAYS`, defaulting to 7, with age-first in-memory retention.
- Return the actual vision model used in vision-backed comparison provider metadata.
- Add backend configuration, retention, and provider-metadata tests.

Acceptance: client-safe metadata is available, expired records are removed before capacity
enforcement, and no secrets or raw image/model payloads are exposed.

Stop and request approval.

---

## Phase 2 — Frontend foundation and API client

- Add typed envelopes, runtime schemas, centralized requests, timeouts, and binary handling.
- Classify validation, backend, network, timeout, and invalid-response failures.
- Preserve request IDs for troubleshooting without exposing unsafe server details.

Acceptance: valid responses are typed, failure categories are distinct, and existing
comparison behavior remains functional.

Stop and request approval.

---

## Phase 3 — Application shell, theme, and Service Status

- Add dashboard navigation, configuration-driven workflow links, logo/home behavior, theme
  controls, icon-only Activity Log entry, and health status with manual refresh.
- Do not add background polling.

Acceptance: disabled features are absent, theme behavior persists, health states are correct,
and the shell is responsive and keyboard accessible.

Stop and request approval.

---

## Phase 4 — Dashboard and Recent Comparisons

- Add enabled-workflow cards and session-local Recent Comparisons.
- Persist only safe comparison metadata in `sessionStorage`, newest first.

Acceptance: completed comparisons appear in the session, the empty state works, and no images,
prompts, credentials, headers, or full responses are persisted.

Stop and request approval.

---

## Phase 5 — Current Sprint workflow

- Complete one-image selection, drag-and-drop, validation, preview/removal/replacement,
  configuration-driven report selection, submission, errors, retry, and result handling.
- Label missing/extra interpretation as heuristic when returned.

Acceptance: exactly one valid image is required, duplicate submission is prevented, and
successful results enter Recent Comparisons without hardcoded provider/model names.

Stop and request approval.

---

## Phase 6 — Regression workflow

- Complete baseline/current uploads, configuration-driven Pixel/Text/Hybrid selection,
  report selection, multipart submission, previews, errors, retry, and result state.
- Clearly distinguish deterministic pixel and vision analysis modes.

Acceptance: both images and an enabled mode are required, multipart names match the API, and
successful results enter Recent Comparisons.

Stop and request approval.

---

## Phase 7 — Unified results and provider provenance

- Add shared result, score, severity, finding, threshold, timestamp, and provenance components.
- Show Resemble.js for Pixel, actual provider/model for vision, fallback origin when used, and
  separate Pixel Evidence from AI Analysis in Hybrid.
- Remove obsolete duplicate result components.

Acceptance: provenance is accurate, Pixel has no LLM branding, and missing metadata is not
fabricated.

Stop and request approval.

---

## Phase 8 — Diff-image view

- Present Baseline, Current, and Diff for eligible Pixel and Hybrid results.
- Add loading, unavailable, backend, network, timeout, retry, accessibility, and URL cleanup.

Acceptance: incompatible modes do not request diffs, missing diffs do not render broken images,
and all image panels are meaningfully labeled.

Stop and request approval.

---

## Phase 9 — Report downloads

- Add configuration-driven HTML, PDF, and JSON actions with independent download states.
- Use safe filenames and revoke temporary download URLs.

Acceptance: enabled formats download valid files, disabled formats are unavailable, and a
download failure does not discard the result.

Stop and request approval.

---

## Phase 10 — User activity-log view

- Add the dedicated full-width view, disabled message, server-side filters, safe details,
  manual refresh, and all applicable UI states.
- Do not poll and do not audit activity-log reads.

Acceptance: records and filters match the API, enabled-empty and disabled states differ, and
no sensitive information is displayed.

Stop and request approval.

---

## Phase 11 — Accessibility, responsive design, and final hardening

- Complete unit/component tests, API mocks, keyboard and focus review, status announcements,
  contrast, responsive layouts, theme coverage, build checks, and backend contract tests.
- Do not introduce browser-automation product flow.

Acceptance: applicable screens cover all required states, builds and tests pass, configuration
is not hardcoded, persistence remains safe, and core workflows work across supported widths
and keyboard input.

Stop and request final approval.

---

# 25. Coding-Agent Rules

The implementation specification must work with:

- Codex
- Claude
- GitHub Copilot
- Cursor
- other IDE-integrated coding agents

The coding agent must follow these rules:

 1. Do not invent requirements that contradict this document.
 2. Do not hardcode provider names, model IDs, thresholds, feature availability, or report formats in business logic.
 3. Keep provider SDK code behind provider abstractions.
 4. Keep deterministic pixel comparison separate from LLM analysis.
 5. Generate HTML, PDF, and JSON from one normalized result model.
 6. Validate all external model responses before use.
 7. Use TypeScript types and runtime schema validation at API/provider boundaries.
 8. Keep controllers thin; orchestration belongs in services.
 9. Add automated tests with each backend phase.
10. Do not begin the next implementation phase until the user approves the current phase.
11. Do not begin UI/UX implementation before the API/backend phases are complete and approved.
12. When a requirement is ambiguous, prefer the safest implementation consistent with this architecture rather than silently adding a new product behavior.

---

# 26. Definition of Done

The project is complete when:

- both Current Sprint and Regression flows work end-to-end
- regression supports pixel, text, and hybrid modes
- pixel comparison is deterministic
- Gemini is supported as primary vision provider
- OpenAI is supported as fallback vision provider
- reporting model/provider is independently configurable
- scoring and thresholds are configurable
- HTML, PDF, and JSON reports derive from the same normalized result
- HTML/PDF include the requested severity pie chart presentation
- report downloads work
- Light/Dark/System themes work and persist
- API and provider failures return standardized errors
- provider fallback behavior is tested
- frontend reflects server-side feature toggles
- no browser automation is used
- backend is implemented and approved before UI/UX work

---

# 27. Refined Prompt for Codex / IDE Coding Agent

## Context

You are a Senior Software Architect and implementation agent specializing in AI-assisted QA tooling, visual regression systems, Node.js/Express APIs, React/TypeScript applications, deterministic image comparison, multimodal LLM integration, and implementation-ready software architecture.

You are working inside the workspace:

```text
visual-regression-service
```

Your source of truth is this `Architecture.md` file.

## Objective

Implement the Visual Regression Service defined in this architecture incrementally and production-style, while keeping the solution appropriate for a development/learning environment.

## Mandatory implementation constraints

- Implement **backend APIs first**.
- Do not begin frontend implementation until all backend phases are complete and approved.
- After each phase, summarize exactly what was implemented, list files changed, list tests executed/results, list open limitations, and ask for explicit approval before continuing.
- Do not implement the next phase until approval is given.
- Entry point is manual screenshot upload only. Do not add Playwright, Selenium, browser automation, URL crawling, or automatic screenshot capture.
- Top-level workflows are `Current Sprint` and `Regression`.
- `Current Sprint` accepts one image and performs Vision-LLM UI analysis.
- `Regression` accepts baseline + current screenshots and supports `pixel`, `text`, and `hybrid` sub-modes.
- Pixel comparison must use Resemble.js/Canvas and must never be performed by an LLM.
- Vision provider routing must support configurable Gemini primary and OpenAI fallback providers.
- Use environment variables for provider/model names. Do not hardcode model IDs.
- Reporting provider/model must have its own configuration and may be required to differ from the vision model.
- Do not hardcode Groq as the reporting provider.
- Every workflow, sub-mode, provider/model choice, report format, score weight, threshold, file-size limit, and relevant feature flag must be configuration-driven.
- All provider responses must be runtime validated before entering application logic.
- All validation modes must produce one canonical normalized comparison result.
- HTML, PDF, and JSON reports must be generated from that normalized result.
- HTML/PDF reports must include findings, scores, screenshots, thresholds, timestamps, model metadata, severity tables, a severity pie chart with data labels, and a legend aligned to the right.
- Add REST report downloads for HTML, PDF, and JSON.
- Frontend must expose report download buttons with loading, disabled, and error states.
- Frontend must support Light, Dark, and System Default themes using centralized CSS variables, `localStorage`, startup flash prevention, accessibility, and theme-safe charts.
- UI theme must never influence comparison, scoring, LLM analysis, or report data.
- Use standardized REST response/error envelopes and API versioning under `/api/v1`.
- Keep controllers thin and business logic inside services.
- Keep Gemini/OpenAI SDK code behind provider interfaces.
- Add tests during each backend phase; provider integrations must be mockable.

## Implementation sequence

The existing backend foundation is the starting baseline. Follow the Phase 0 through Phase 11
sequence in §24 exactly. Implement only the currently approved phase.

Do not skip phases or merge later phases into earlier ones unless explicitly instructed.

## Response format after each phase

Return only:

```text
Phase completed:

Implemented:
- ...

Files added/changed:
- ...

APIs/components implemented:
- ...

How to run/test:
- ...

Tests executed:
- ...

Known limitations / deferred items:
- ...

Acceptance criteria:
- Passed/Failed: ...

Ready for review. Approve this phase to continue to the next phase.
```

Do not continue automatically.
```
