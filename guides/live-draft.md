# Preview an unsaved draft

[Open Kumwe Studio](https://studio.kumwe.net/) · [Integration guide](https://studio.kumwe.net/guides/integrate/) · [Agent guide](https://studio.kumwe.net/agents.md)

The playground can render an unsaved edit with PHP in your browser. Previewing the same edit
with a site's private data, permissions and theme requires the proposed host workflow below.
Studio 0.1.0-beta.14 does not implement the proposed HTTP operations. Keep
`session.preview.enabled` false on configured HTTP mounts using that release.

## What you can try today

Select **Start PHP preview** directly in a compatible editor. The separate **PHP demo**
always offers a matching editor and Producer. Each page opens its own draft, so download
your project before switching and use **Import project JSON** to reopen a compatible project.

1. Open the [walking tour](https://studio.kumwe.net/php/?demo=tour) and choose **Start PHP preview**. Wait for **Current draft** and the heading
   **Explore Windhoek on foot**.
2. In **Content**, change **Tour title** to **Ontdek Windhoek te voet** and press Tab. Both the PHP
   preview and the **Blueprint** canvas follow the accepted change automatically. In beta.14 this
   field commits when you leave it. A selected block's scalar text control updates as you type.
3. Open **Inspect the current Model, Blueprint and Entry**. Change the title again and press Tab.
   Only the Entry value should change. Even after two quick edits the preview should show the
   last title.
4. Choose **Stop PHP preview**. The result clears and the draft remains editable. Restarting uses
   the current draft. Choose **Download project JSON** before leaving the page to keep your work.

## How the local preview works

The PHP demo pairs Studio 0.1.0-beta.14 with Producer 0.9.0. A browser worker runs PHP 8.4
using WebAssembly.
On each accepted edit or project replacement, the playground clears the previous result and
exports the project. It allows one active render and keeps only the newest pending snapshot.
It displays a result only if the request still matches the latest generation and the exported
project bytes still match. Stopping terminates the worker. A failed render or a 45-second timeout
leaves the local editor available.

The worker validates a canonical project and resolves static values and direct Entry fields.
The host resolves the bundled illustrations by ID. Missing data, private queries and transforms can produce a fallback or an unavailable value.
The sandboxed frame displays HTML and CSS with interaction disabled. The separate **Public example**
shows a fixed tour with its own theme and itinerary. Editing your draft cannot change that page.

## Which previews exist today?

| Surface                   | What it shows                                                | Boundary                                                                                        |
| ------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Local canvas              | Unsaved layout, static values and direct Entry bindings      | The browser cannot supply private host queries, transforms or the site's full rendering policy. |
| Playground PHP preview    | Producer output refreshed after accepted edits               | Runs only while enabled, without an authenticated App session.                                  |
| Studio reference host     | An unsaved Blueprint staged in memory over a preview channel | The sample resolver leaves Entry and context bindings unresolved.                               |
| Kumwe App Content preview | The accepted item rendered by the authenticated host         | The App asks the author to save dirty or new items before using this view.                      |

See the [local canvas test](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/packages/studio-lit/test/local-canvas.test.ts#L109-L138),
[reference resolver](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/examples/reference-host/src/reference-resources.ts#L104-L120),
[HTTP mount check](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/packages/studio-lit/src/hosted-services.ts#L315-L331)
and [App preview](https://github.com/kumwe/app/blob/94c80023cf4f4309ed41e3b8def4517a41b10969/assets/administrator/components/studio-launch.ts#L252-L326).

Avoid saving just to test a change. In App, [saving a layout on an already published item](https://github.com/kumwe/app/blob/94c80023cf4f4309ed41e3b8def4517a41b10969/docs/studio-composition-authoring.md#L100-L109)
can immediately change the public page.

## Proposed author experience

Keep the local canvas responsive during editing. Offer **Preview draft** only when the host supports
the full workflow. Opening it starts a private preview that follows subsequent edits. Label the
saved comparison **Last saved** and omit it for a new item. Closing preview returns focus to the
author's control. Leave Save and Publish as separate, explicit operations.

For native string inputs, accept each distinct valid value through `setEntryValue` before blur. Keep
input method editor (IME) text local until composition ends. Compare against the current Entry to
avoid emitting the same command on the final input and change events. Leave incomplete typed values
with their controls. Never build a draft by scraping form fields or rendered markup.

## Identify the whole draft

Changing “Explore Windhoek on foot” to “Ontdek Windhoek te voet” changes the Entry alone. Both drafts
have the same Blueprint bytes, node markers and saved revisions. A cache keyed by the Blueprint
digest alone can show the wrong title.

Use the detached snapshot from [`studio-contextual-change`](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/packages/studio-lit/src/contextual-authoring.ts#L1464-L1494).
Track Model, Blueprint and Entry state versions separately within each mount. Also refresh on opening
preview, project replacement, undo or redo, viewport change, renderer reload and save reconciliation.

- Preserve `draftDigest` as the canonical SHA-256 of the Blueprint, as required by the [preview contract](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/contracts/preview.md#draft-identity).
- Define a separate `snapshotDigest` as lowercase hexadecimal SHA-256 over the canonical UTF-8 bytes of
  `{ coordinates, model, blueprint, entry }` from `snapshot.state`. Include the complete authorized
  drafts and their base coordinates. Exclude UI state, credentials, permissions and transport metadata.
- Allocate a unique `renderRequestId` **before staging** for every attempt, including retries and
  viewport switches. Use it as the render payload's `requestId`. Each HTTP envelope also has its own
  request ID. Neither a digest nor an identifier grants access.

## Proposed host operations

Use the [configured HTTP transport](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/contracts/host-transport.md).
The following names describe a proposed addition to the operation registry. They are logical routes,
and the application supplies their URLs.

| Operation                      | Request and response                                                                                                                                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preview/stage` (new)          | Send `arguments.request` with the four snapshot members, `snapshotDigest`, `renderRequestId` and semantic viewport. After validation, return the attempt ID, both digests, Blueprint ID and base revision, and expiry.                 |
| `preview/render` (existing)    | Send the existing `arguments.payload` with artifact ID, base revision, Blueprint digest, attempt ID and viewport. Resolve only that staged attempt in a live session. Return the existing correlated marker inventory and diagnostics. |
| `preview/cancel-attempt` (new) | Send `arguments.renderRequestId`. Revoke that attempt and its pending presentation within the authenticated scope. Return an empty acknowledgement. A late cancellation of A cannot revoke B.                                          |

The host authenticates and authorizes each step. Bind the attempt to the actor, site, browser session,
target, resource context, session generation, negotiated protocol, renderer, theme, locale and active
contributions. Recheck the base coordinates, artifact relationships, permitted field changes, media,
blocks and bindings. Validate new drafts against the approved blank or reusable-type launch. Reject
forbidden fields and stale coordinates. Recompute both digests after validation and verify the stage
receipt in the client. Never silently substitute stored values when a stage is absent or expired.

## Render and discard safely

1. Wait for the existing `PreviewClient` and `PreviewHost` handshake. Pin the source, origin, channel,
   generation and wire version. Coalesce synchronous changes at the [existing microtask boundary](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/decisions/0023-shell-preview-surface-binding.md).
   Keep only the latest pending snapshot and enforce the host's byte and request limits.
2. Stage through the configured adapter. Keep temporary data private and bounded, with a short expiry
   and explicit cleanup. A preview must never allocate a content revision, create a type, start a
   workflow or publish. Keep draft values, credentials and rendered markup out of URLs and logs.
3. Render with the host's normal template, theme and authorized binding resolution over the staged
   values. In App, reuse the [single-use document and stylesheet delivery](https://github.com/kumwe/app/blob/94c80023cf4f4309ed41e3b8def4517a41b10969/docs/roadmap/decisions/0017-authenticated-studio-preview.md#decision).
   Keep responses private, non-cacheable and excluded from indexing. Preserve the dedicated frame policy.
   Return only the request ID, Blueprint digest, marker inventory and diagnostics in the render result.
4. On a newer edit, abort pending work and invalidate the prior marker map and measurements immediately.
   Check the current generation and attempt before revealing any document, accepting markers or updating
   geometry, even if a callback ignores cancellation. Purge expired or superseded drafts and output.
   On teardown, release the channel, listeners, grants and temporary data.
5. Announce **Updating**, **Current**, **Stale** or **Unavailable** without moving focus. Preserve
   authorized editing on failure. A refusal or conflict must remain visible. Never present local output
   as an authenticated result. After a save, rebase on the accepted revisions and preview any newer
   unsaved changes that remain.

## Compatibility and acceptance

First define the optional operations and fixtures in Studio's [operation registry](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/schemas/host-operations.schema.json).
Preserve the current digest-only `preview/cancel` for legacy sessions. Negotiate the complete live
capability separately. Keep the closed `0.1.0-draft.2` channel payloads unchanged. A new channel shape
requires a new negotiated wire version. Release Studio first, then implement its exact contract pin
in Producer, then update App's server and matching browser assets together. A host with partial
support should continue offering only its existing capabilities.

Before enabling the feature, replay the same cases through the browser and host implementations.

- Edit only the title twice and deliver the first response last. Verify the second title, unchanged
  Blueprint digest, different snapshot digests, correct focus and zero saves.
- Test IME composition, undo, redo, a new field and binding, an empty start and a reusable-type start.
  Verify that a save completing during typing leaves the later edits dirty.
- Switch widths, retry identical content and close preview mid-render. Reject stale measurements, old
  cancellations, expired grants, replay and cross-user or cross-mount access.
- Exercise invalid bindings, excessive size, rate limits, permission loss and revision conflicts.
  Check that no preview creates durable business data or changes public output.
- Compare the approved draft with the same content rendered after an explicit save under identical
  theme, locale and permissions. Verify keyboard operation, screen-reader status and focus return.
