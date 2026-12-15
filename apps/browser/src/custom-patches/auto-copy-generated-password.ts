import {
  ClipboardOptions,
  PlatformUtilsService,
} from "@bitwarden/common/platform/abstractions/platform-utils.service";
import { GeneratedCredential } from "@bitwarden/generator-core";

/**
 * Custom fork patch helper: automatically copies a generated password to the clipboard.
 * Kept isolated in its own module so upstream rebases stay minimal and conflict-free.
 */
export function copyGeneratedPasswordToClipboard(
  platformUtilsService: PlatformUtilsService,
  password: string | null | undefined,
  options?: ClipboardOptions,
): void {
  if (!password) {
    return;
  }

  platformUtilsService.copyToClipboard(password, options);
}

/**
 * Copies a GeneratedCredential to the clipboard only when it is a password/passphrase
 * (category === "password"), avoiding overwriting the clipboard for usernames or emails.
 */
export function copyGeneratedCredentialIfPassword(
  platformUtilsService: PlatformUtilsService,
  generated: GeneratedCredential | null | undefined,
  options?: ClipboardOptions,
): void {
  if (!generated || generated.category !== "password") {
    return;
  }

  copyGeneratedPasswordToClipboard(platformUtilsService, generated.credential, options);
}
