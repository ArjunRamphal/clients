import { catchError, filter, firstValueFrom, Observable, of, timeout } from "rxjs";

import { Account, AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import {
  BuiltIn,
  CredentialGeneratorService,
  PassphraseGenerationOptions,
  PasswordGenerationOptions,
} from "@bitwarden/generator-core";

export type InlinePasswordGeneratorMode = "password" | "passphrase";

export type InlinePasswordGeneratorOptions = {
  mode: InlinePasswordGeneratorMode;
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  number: boolean;
  special: boolean;
  numWords: number;
  capitalize: boolean;
  includeNumber: boolean;
  wordSeparator: string;
};

export type InlinePasswordGeneratorOptionsPatch = Partial<InlinePasswordGeneratorOptions>;

export type PasswordStrengthLevel = "weak" | "fair" | "good" | "strong";

export type PasswordStrengthInfo = {
  level: PasswordStrengthLevel;
  label: string;
};

export const DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS: InlinePasswordGeneratorOptions = {
  mode: "password",
  length: 20,
  uppercase: true,
  lowercase: true,
  number: true,
  special: true,
  numWords: 4,
  capitalize: true,
  includeNumber: true,
  wordSeparator: "-",
};

/**
 * Estimates password strength from length and active character pool size.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthInfo {
  if (!password) {
    return { level: "weak", label: "Weak Password" };
  }

  let poolSize = 0;
  if (/[a-z]/.test(password)) {
    poolSize += 26;
  }
  if (/[A-Z]/.test(password)) {
    poolSize += 26;
  }
  if (/[0-9]/.test(password)) {
    poolSize += 10;
  }
  if (/[^a-zA-Z0-9]/.test(password)) {
    poolSize += 32;
  }

  const entropyBits = poolSize > 0 ? password.length * Math.log2(poolSize) : 0;

  if (entropyBits >= 80) {
    return { level: "strong", label: "Strong Password" };
  }
  if (entropyBits >= 60) {
    return { level: "good", label: "Good Password" };
  }
  if (entropyBits >= 40) {
    return { level: "fair", label: "Fair Password" };
  }
  return { level: "weak", label: "Weak Password" };
}

function getActiveAccount$(accountService: Pick<AccountService, "activeAccount$">) {
  return accountService.activeAccount$.pipe(filter((a): a is Account => a !== null));
}

/**
 * Reads the active user's current password/passphrase generator preferences and settings.
 */
export async function getInlinePasswordGeneratorOptions(
  generatorService: Pick<CredentialGeneratorService, "preferences" | "settings">,
  accountService: Pick<AccountService, "activeAccount$">,
): Promise<InlinePasswordGeneratorOptions> {
  try {
    const account$ = getActiveAccount$(accountService);
    const [preferences, passwordSettings, passphraseSettings] = await Promise.all([
      firstValueFrom(generatorService.preferences({ account$ })),
      firstValueFrom(generatorService.settings(BuiltIn.password, { account$ })),
      firstValueFrom(generatorService.settings(BuiltIn.passphrase, { account$ })),
    ]);

    const mode: InlinePasswordGeneratorMode =
      preferences?.password?.algorithm === "passphrase" ? "passphrase" : "password";

    return {
      mode,
      length: passwordSettings?.length ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.length,
      uppercase: passwordSettings?.uppercase ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.uppercase,
      lowercase: passwordSettings?.lowercase ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.lowercase,
      number: passwordSettings?.number ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.number,
      special: passwordSettings?.special ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.special,
      numWords: passphraseSettings?.numWords ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.numWords,
      capitalize:
        passphraseSettings?.capitalize ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.capitalize,
      includeNumber:
        passphraseSettings?.includeNumber ??
        DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.includeNumber,
      wordSeparator:
        passphraseSettings?.wordSeparator ??
        DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.wordSeparator,
    };
  } catch {
    return { ...DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS };
  }
}

/**
 * Writes `nextValue` to a `UserStateSubject` and waits until the subject emits a value
 * matching `isPersisted`, preventing races where subsequent reads/generations see stale state.
 */
async function writeAndAwaitSubject<T>(
  subject: Observable<T> & { next: (value: T) => void },
  nextValue: T,
  isPersisted: (value: T) => boolean,
): Promise<void> {
  const persisted$ = firstValueFrom(
    subject.pipe(
      filter(isPersisted),
      timeout(2000),
      catchError(() => of(nextValue)),
    ),
  );
  subject.next(nextValue);
  await persisted$;
}

/**
 * Persists partial inline generator option updates back into Bitwarden's generator settings
 * and returns the resulting options snapshot.
 */
export async function updateInlinePasswordGeneratorOptions(
  generatorService: Pick<CredentialGeneratorService, "preferences" | "settings">,
  accountService: Pick<AccountService, "activeAccount$">,
  patch: InlinePasswordGeneratorOptionsPatch,
): Promise<InlinePasswordGeneratorOptions> {
  const account$ = getActiveAccount$(accountService);

  if (patch.mode === "password" || patch.mode === "passphrase") {
    const preferencesSubject = generatorService.preferences({ account$ });
    const currentPrefs = await firstValueFrom(preferencesSubject);
    if (currentPrefs?.password?.algorithm !== patch.mode) {
      const targetMode = patch.mode;
      await writeAndAwaitSubject(
        preferencesSubject,
        {
          ...currentPrefs,
          password: {
            algorithm: targetMode,
            updated: new Date(),
          },
        },
        (prefs) => prefs?.password?.algorithm === targetMode,
      );
    }
  }

  const hasPasswordPatch =
    patch.length !== undefined ||
    patch.uppercase !== undefined ||
    patch.lowercase !== undefined ||
    patch.number !== undefined ||
    patch.special !== undefined;

  if (hasPasswordPatch) {
    const passwordSubject = generatorService.settings(BuiltIn.password, { account$ });
    const current: PasswordGenerationOptions = (await firstValueFrom(passwordSubject)) ?? {};
    const nextLength =
      patch.length !== undefined
        ? Math.min(128, Math.max(5, Math.round(patch.length)))
        : (current.length ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.length);

    const nextUppercase = patch.uppercase ?? current.uppercase ?? true;
    let nextLowercase = patch.lowercase ?? current.lowercase ?? true;
    const nextNumber = patch.number ?? current.number ?? true;
    const nextSpecial = patch.special ?? current.special ?? true;

    // Ensure at least one character set stays enabled.
    if (!nextUppercase && !nextLowercase && !nextNumber && !nextSpecial) {
      nextLowercase = true;
    }

    await writeAndAwaitSubject(
      passwordSubject,
      {
        ...current,
        length: nextLength,
        uppercase: nextUppercase,
        lowercase: nextLowercase,
        number: nextNumber,
        special: nextSpecial,
        minUppercase: nextUppercase ? Math.max(1, current.minUppercase ?? 1) : 0,
        minLowercase: nextLowercase ? Math.max(1, current.minLowercase ?? 1) : 0,
        minNumber: nextNumber ? Math.max(1, current.minNumber ?? 1) : 0,
        minSpecial: nextSpecial ? Math.max(1, current.minSpecial ?? 1) : 0,
      },
      (settings) =>
        settings?.length === nextLength &&
        settings?.uppercase === nextUppercase &&
        settings?.lowercase === nextLowercase &&
        settings?.number === nextNumber &&
        settings?.special === nextSpecial,
    );
  }

  const hasPassphrasePatch =
    patch.numWords !== undefined ||
    patch.capitalize !== undefined ||
    patch.includeNumber !== undefined ||
    patch.wordSeparator !== undefined;

  if (hasPassphrasePatch) {
    const passphraseSubject = generatorService.settings(BuiltIn.passphrase, { account$ });
    const current: PassphraseGenerationOptions = (await firstValueFrom(passphraseSubject)) ?? {};
    const nextNumWords =
      patch.numWords !== undefined
        ? Math.min(20, Math.max(3, Math.round(patch.numWords)))
        : (current.numWords ?? DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS.numWords);
    const nextCapitalize = patch.capitalize ?? current.capitalize ?? true;
    const nextIncludeNumber = patch.includeNumber ?? current.includeNumber ?? true;
    const nextWordSeparator = patch.wordSeparator ?? current.wordSeparator ?? "-";

    await writeAndAwaitSubject(
      passphraseSubject,
      {
        ...current,
        numWords: nextNumWords,
        capitalize: nextCapitalize,
        includeNumber: nextIncludeNumber,
        wordSeparator: nextWordSeparator,
      },
      (settings) =>
        settings?.numWords === nextNumWords &&
        settings?.capitalize === nextCapitalize &&
        settings?.includeNumber === nextIncludeNumber &&
        settings?.wordSeparator === nextWordSeparator,
    );
  }

  return getInlinePasswordGeneratorOptions(generatorService, accountService);
}
