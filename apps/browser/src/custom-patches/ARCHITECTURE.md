# Bitwarden Browser Extension Architecture Map (Firefox MV2 OSS)

Compact reference for `apps/browser` and the shared `libs/` packages it relies on, tailored for developing isolated patches in `apps/browser/src/custom-patches/`.

## 1. Runtime Contexts & Entry Points

The extension runs in three isolated browser contexts defined in `apps/browser/webpack.config.js`:

1. **Background (`apps/browser/src/platform/background.ts` -> `src/background/main.background.ts`)**
   - Always-on background page (Firefox MV2).
   - Owns crypto/vault state, sync, messaging, autofill orchestration, context menus, and keyboard commands.
   - **No Angular allowed** (enforced by ESLint).
   - Key modules:
     - `src/background/`: `main.background.ts`, `runtime.background.ts`, `commands.background.ts`, `idle.background.ts`
     - `src/autofill/background/`: `overlay.background.ts` (inline webpage menu & generated password fill), `notification.background.ts`, `overlay-notifications.background.ts`, `context-menus.background.ts`, `tabs.background.ts`, `web-request.background.ts`, `auto-submit-login.background.ts`

2. **Popup (`apps/browser/src/popup/main.ts` -> `bootstrap.ts` -> `app.module.ts`)**
   - Angular app rendered inside the extension popup and sidebar.
   - `src/popup/main.ts` is strictly limited by ESLint so the popup renders without blank flashes; app code is bootstrapped via `src/popup/bootstrap.ts`.
   - Bottom navigation tabs (`src/popup/tabs-v2.component.html`, routes in `src/popup/app-routing.module.ts`):
     - **Vault** (`src/vault/popup/components/vault/vault.component.ts`)
     - **Generator** (`src/tools/popup/generator/credential-generator.component.ts`)
     - **Send** (`src/tools/popup/send-v2/send-v2.component.ts`)
     - **Health** (`src/dirt/health/popup/health.component.ts`)
     - **Settings** (`src/tools/popup/settings/settings-v2.component.ts`)

3. **Content Scripts & Inline Overlays (`apps/browser/src/autofill/content/` and `src/autofill/overlay/`)**
   - Injected into web pages for form detection, autofill, inline dropdown menus (`overlay/inline-menu/`), and save/update notification bars (`overlay/notifications/`).
   - Communicates with `overlay.background.ts` and `runtime.background.ts` via browser extension messaging.
   - **No Angular allowed.**

## 2. ESLint & Directory Boundaries (Critical)

Defined in root `eslint.config.mjs` (lines 489-540):

- `apps/browser/src/**/*.ts`: **forbids `@angular` imports** and `**/popup/*` imports (protects background/content bundles from pulling in Angular).
- `apps/browser/src/**/popup/**/*.ts`: **allows `@angular` imports**.
- **Rule for custom patches:**
  - Background / shared pure TypeScript helpers go in `apps/browser/src/custom-patches/`.
  - Angular popup services and components MUST go in `apps/browser/src/custom-patches/popup/`.

## 3. Vault UI: Two Parallel UI Paths (`VFO1Foundation` Flag)

`apps/browser/src/vault/popup/components/vault/vault.component.html` switches between two UI trees based on `FeatureFlag.VFO1Foundation`:

| Feature Flag                                                    | Active UI Path                                                                                  | Search & Filter Toolbar                                                                    |
| :-------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| **`vfo1Enabled() === true`** (active in current Firefox builds) | `<app-vault-popup-list-table>` (`src/vault/popup/components/vault/vault-popup-list-table/`)     | `<bit-table-toolbar>` from `libs/components/src/table/v2/bit-table-toolbar.component.html` |
| **`vfo1Enabled() === false`** (legacy fallback)                 | `<app-vault-header>` + `<app-vault-list-items-container>` (`src/vault/popup/components/vault/`) | `<app-vault-search>` + `<app-vault-list-filters>`                                          |

### Content Projection Slots in `<bit-table-toolbar>` (Important)

`libs/components/src/table/v2/bit-table-toolbar.component.html` uses named `<ng-content>` projection and **silently drops unmatched children**:

- `select="bit-search"` (search input on top row)
- `select="[slot=end]"` (controls in `<bit-button-group>`; wraps cleanly below the search row in narrow popups)
- `select="bit-filter-menu, bit-filter-toggle, bit-filter-divider"` (filter chips; collapsed into the filter dialog behind `bwi-sliders` in narrow popups)

Always inspect a host component's template before inserting custom elements inside it.

## 4. Core Vault & Search Data Flow

- **List items (`CipherListView` vs. `CipherView`):**
  - `VaultPopupItemsService` (`src/vault/popup/services/vault-popup-items.service.ts`) subscribes to `CipherService.cipherListViewsIncludingRestricted$(userId)` for fast list rendering.
  - `CipherListView` is a lightweight projection and **does NOT include decrypted `login.password`**.
  - To access full decrypted fields (like `cipher.login?.password` or `cipher.viewPassword`), call `CipherService.getAllDecrypted(userId)` or `CipherService.cipherViews$(userId)`.
- **Search pipeline:**
  - `VaultPopupItemsService.searchText` reads from `VaultPopupListTableFiltersService.searchText()` (when VFO1 is on) or `PopupViewCacheService` (`"vault-search-text"`, when VFO1 is off).
  - `_effectiveSearchText$` gates queries via `SearchService.isSearchable(text)` (2+ chars for Latin locales, 1+ for CJK).
  - `_filteredCipherList$` runs search via `libs/common/src/vault/services/search.service.ts` (basic multi-term search on name, id, subtitle, login URIs, and notes; or Lunr if query starts with `>`), then applies `withRevealedViews`.
  - Downstream streams (`filteredCiphers$`, `autoFillCiphers$`, `VaultPopupListTableService`) all derive from `_filteredCipherList$`, making it the single best hook point for search customizations.

## 5. Password Generation Entry Points

1. **Inline webpage overlay:** `fillGeneratedPassword` in `src/autofill/background/overlay.background.ts`
2. **Popup Generator tab:** `src/tools/popup/generator/credential-generator.component.ts` & `.html`
3. **Popup Add/Edit Login form:** `src/vault/popup/services/browser-cipher-form-generation.service.ts`

Clipboard writes should go through `PlatformUtilsService.copyToClipboard` so Bitwarden's auto-clear clipboard timeout is preserved.

## 6. Shared Monorepo Libraries Most Relevant to `apps/browser`

- `libs/common/src/vault/`: `CipherService`, `SearchService`, `CipherView`, `CipherViewLikeUtils`, `VaultSettingsService`
- `libs/components/src/`: Bitwarden design system (`bit-table-v2`, `bit-table-toolbar`, `bit-search`, `bit-filter-menu`, `bit-filter-toggle`, `bitIconButton`, `bitButton`, etc.)
- `libs/vault/src/`: Shared vault UI components, scope/filter helpers, VFO1 terminology pipes
- `libs/tools/src/`: Generator services and Send models

## 7. Local Build, Test & CI Reference

- **Custom patch unit tests (from `apps/browser`):**
  `npx jest src/custom-patches/ src/autofill/background/overlay.background.spec.ts`
- **Production Firefox MV2 OSS build (from `apps/browser`):**
  `npm run build:prod:firefox` (outputs to `apps/browser/build/`; load `manifest.json` in `about:debugging#/runtime/this-firefox`)
- **CI workflow:** `.github/workflows/custom-build-firefox.yml` runs tests, builds `oss-dist-firefox.zip`, appends `.${GITHUB_RUN_NUMBER}` to `manifest.json` version, overrides `browser_specific_settings.gecko.id` from `vars.FIREFOX_ADDON_ID`, and signs an unlisted `.xpi` via AMO.
