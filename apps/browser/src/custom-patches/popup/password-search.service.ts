import { Injectable, signal } from "@angular/core";
import { BehaviorSubject } from "rxjs";

import { UserId } from "@bitwarden/common/types/guid";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { SearchService } from "@bitwarden/common/vault/abstractions/search.service";
import { CipherViewLike } from "@bitwarden/common/vault/utils/cipher-view-like-utils";

/**
 * Manages the opt-in "include passwords in search" toggle for the browser popup vault search.
 * Kept in memory only (defaults to off when the popup reopens).
 */
@Injectable({
  providedIn: "root",
})
export class CustomPasswordSearchService {
  private readonly _includePasswords$ = new BehaviorSubject<boolean>(false);

  readonly includePasswords$ = this._includePasswords$.asObservable();
  readonly includePasswords = signal<boolean>(false);

  toggle(): void {
    this.setEnabled(!this._includePasswords$.value);
  }

  setEnabled(enabled: boolean): void {
    if (this._includePasswords$.value === enabled) {
      return;
    }
    this.includePasswords.set(enabled);
    this._includePasswords$.next(enabled);
  }
}

export interface PasswordSearchParams<C extends CipherViewLike> {
  userId: UserId;
  searchText: string;
  ciphers: C[];
  includePasswords: boolean;
  searchService: Pick<SearchService, "searchCiphers">;
  cipherService: Pick<CipherService, "getAllDecrypted">;
}

/**
 * Runs Bitwarden's standard cipher search and, when `includePasswords` is enabled,
 * unions in ciphers from `ciphers` whose decrypted login password matches all search terms.
 */
export async function searchCiphersWithPasswordMatch<C extends CipherViewLike>({
  userId,
  searchText,
  ciphers,
  includePasswords,
  searchService,
  cipherService,
}: PasswordSearchParams<C>): Promise<C[]> {
  const baseMatches = (await searchService.searchCiphers(userId, null, searchText, ciphers)) as C[];

  if (!includePasswords || !searchText || searchText.trim() === "") {
    return baseMatches;
  }

  const terms = searchText.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) {
    return baseMatches;
  }

  const decryptedCiphers = await cipherService.getAllDecrypted(userId);
  const passwordMatchedIds = new Set<string>();

  for (const cipher of decryptedCiphers) {
    if (cipher.id == null || cipher.viewPassword === false) {
      continue;
    }
    const password = cipher.login?.password;
    if (!password) {
      continue;
    }
    const lowerPassword = password.toLowerCase();
    if (terms.every((term) => lowerPassword.includes(term))) {
      passwordMatchedIds.add(String(cipher.id));
    }
  }

  if (passwordMatchedIds.size === 0) {
    return baseMatches;
  }

  const alreadyMatchedIds = new Set<string>(
    baseMatches.filter((c) => c.id != null).map((c) => String(c.id)),
  );

  const extraMatches = ciphers.filter(
    (c) =>
      c.id != null && passwordMatchedIds.has(String(c.id)) && !alreadyMatchedIds.has(String(c.id)),
  );

  return extraMatches.length > 0 ? [...baseMatches, ...extraMatches] : baseMatches;
}
