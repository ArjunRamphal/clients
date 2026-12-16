# Personal Bitwarden Browser Fork (`custom-browser-patches`)

This fork tracks official Bitwarden `browser-v*` release tags and keeps custom tweaks as small, isolated commits on the `custom-browser-patches` branch.

See `apps/browser/src/custom-patches/ARCHITECTURE.md` for a map of `apps/browser` entry points, ESLint boundaries, VFO1 vs. legacy UI paths, and core services.

## Custom Patches

1. **Auto-copy generated passwords to clipboard**
   - Isolated helper: `apps/browser/src/custom-patches/auto-copy-generated-password.ts`
   - Hooks:
     - Inline webpage popup (`fillGeneratedPassword` in `apps/browser/src/autofill/background/overlay.background.ts`)
     - Extension popup Generator tab (`apps/browser/src/tools/popup/generator/credential-generator.component.ts`)
     - Extension popup Add/Edit Login password generator (`apps/browser/src/vault/popup/services/browser-cipher-form-generation.service.ts`)
   - Respects Bitwarden's built-in clipboard clear timeout via `PlatformUtilsService.copyToClipboard`.
2. **Opt-in password matching in vault search**
   - Isolated service, toggle component, and tests:
     - `apps/browser/src/custom-patches/popup/password-search.service.ts`
     - `apps/browser/src/custom-patches/popup/password-search-toggle.component.ts`
     - `apps/browser/src/custom-patches/popup/password-search.spec.ts`
   - Minimal hooks:
     - Search pipeline in `apps/browser/src/vault/popup/services/vault-popup-items.service.ts`
     - Key-icon toggle button next to the search input in `vault-header.component.html` and `vault-popup-list-table.component.html`
   - Persists across popup open/close via `VAULT_SETTINGS_DISK`; when toggled on, immediately unions case-insensitive substring/multi-term login password matches with standard search results while respecting active filters and `viewPassword` permissions.
3. **Rich inline webpage password generator popup**
   - Isolated options helper, Bitwarden-themed Lit UI, and tests:
     - `apps/browser/src/custom-patches/inline-password-generator-options.ts`
     - `apps/browser/src/custom-patches/inline-password-generator-ui.ts`
     - `apps/browser/src/custom-patches/inline-password-generator.spec.ts`
   - Minimal hooks:
     - `apps/browser/src/autofill/overlay/inline-menu/pages/list/autofill-inline-menu-list.ts` (renders rich UI and expands iframe max-height while showing the generator)
     - `apps/browser/src/autofill/overlay/inline-menu/pages/menu-container/autofill-inline-menu-container.ts` (allows `copyGeneratedPassword` and `updateGeneratedPasswordOptions`)
     - `apps/browser/src/autofill/background/overlay.background.ts` (persists option changes into `CredentialGeneratorService`, handles copy, and regenerates on option change)

## Rebasing onto a New Release Tag

When Bitwarden releases a new browser tag (for example `browser-v2026.12.0`):

```bash
git fetch upstream tag browser-v2026.12.0 --no-tags
git checkout custom-browser-patches
git rebase --onto browser-v2026.12.0 <previous-base-tag> custom-browser-patches
git push --force-with-lease origin custom-browser-patches
```

Pushing to `custom-browser-patches` automatically triggers `.github/workflows/custom-build-firefox.yml` to test and build the Firefox extension artifact.

## Installing in Firefox

- **Option 1 (Signed `.xpi` for standard Firefox):**
  1. Generate API credentials at https://addons.mozilla.org/developers/addon/api/key/
  2. In your GitHub fork's **Settings > Secrets and variables > Actions**, add:
     - Secret `AMO_JWT_ISSUER`
     - Secret `AMO_JWT_SECRET`
     - Variable `FIREFOX_ADDON_ID` (any unique email-style ID, e.g. `bitwarden-custom@arjunramphal.local`)
  3. Re-run the **Build Custom Firefox Extension** workflow and download the signed `.xpi` artifact.
- **Option 2 (Unsigned zip in Firefox Developer Edition / Nightly):**
  1. Download `bitwarden-custom-firefox-*.zip` from the GitHub Actions run.
  2. Set `xpinstall.signatures.required` to `false` in `about:config`, or load temporarily via `about:debugging`.
