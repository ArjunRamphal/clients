import { mock } from "jest-mock-extended";
import { BehaviorSubject } from "rxjs";

import { Account, AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { UserId } from "@bitwarden/common/types/guid";
import {
  BuiltIn,
  CredentialGeneratorService,
  CredentialPreference,
  PassphraseGenerationOptions,
  PasswordGenerationOptions,
} from "@bitwarden/generator-core";

import {
  evaluatePasswordStrength,
  getInlinePasswordGeneratorOptions,
  updateInlinePasswordGeneratorOptions,
} from "./inline-password-generator-options";

describe("evaluatePasswordStrength", () => {
  it("classifies weak, fair, good, and strong passwords", () => {
    expect(evaluatePasswordStrength("").level).toBe("weak");
    expect(evaluatePasswordStrength("abc123").level).toBe("weak");
    expect(evaluatePasswordStrength("Abcdef12").level).toBe("fair");
    expect(evaluatePasswordStrength("Abcdef1234!").level).toBe("good");
    expect(evaluatePasswordStrength("m&#m1*Zd$Et6x%sCd1QQ#&H6h").level).toBe("strong");
  });
});

describe("inline password generator options", () => {
  const account = { id: "user-1" as UserId } as Account;

  function createHarness() {
    const accountService = mock<AccountService>();
    accountService.activeAccount$ = new BehaviorSubject<Account | null>(account);

    const preferences$ = new BehaviorSubject<CredentialPreference>({
      password: { algorithm: "password", updated: new Date() },
      username: { algorithm: "plus", updated: new Date() },
      email: { algorithm: "plus", updated: new Date() },
    } as unknown as CredentialPreference);

    const passwordSettings$ = new BehaviorSubject<PasswordGenerationOptions>({
      length: 16,
      uppercase: true,
      lowercase: true,
      number: true,
      special: false,
      minUppercase: 1,
      minLowercase: 1,
      minNumber: 1,
      minSpecial: 0,
    });

    const passphraseSettings$ = new BehaviorSubject<PassphraseGenerationOptions>({
      numWords: 4,
      capitalize: true,
      includeNumber: false,
      wordSeparator: "-",
    });

    const generatorService = mock<CredentialGeneratorService>();
    generatorService.preferences.mockReturnValue(preferences$ as any);
    generatorService.settings.mockImplementation((metadata: any) => {
      if (metadata === BuiltIn.password) {
        return passwordSettings$ as any;
      }
      if (metadata === BuiltIn.passphrase) {
        return passphraseSettings$ as any;
      }
      throw new Error("Unexpected metadata");
    });

    return {
      accountService,
      generatorService,
      preferences$,
      passwordSettings$,
      passphraseSettings$,
    };
  }

  it("reads current password and passphrase options", async () => {
    const { accountService, generatorService } = createHarness();
    const options = await getInlinePasswordGeneratorOptions(generatorService, accountService);

    expect(options).toEqual({
      mode: "password",
      length: 16,
      uppercase: true,
      lowercase: true,
      number: true,
      special: false,
      numWords: 4,
      capitalize: true,
      includeNumber: false,
      wordSeparator: "-",
    });
  });

  it("updates mode, password length/toggles, and passphrase options", async () => {
    const { accountService, generatorService } = createHarness();

    const updated = await updateInlinePasswordGeneratorOptions(generatorService, accountService, {
      mode: "passphrase",
      length: 32,
      special: true,
      numWords: 6,
      includeNumber: true,
    });

    expect(updated.mode).toBe("passphrase");
    expect(updated.length).toBe(32);
    expect(updated.special).toBe(true);
    expect(updated.numWords).toBe(6);
    expect(updated.includeNumber).toBe(true);
  });

  it("keeps lowercase enabled if all character sets are disabled", async () => {
    const { accountService, generatorService } = createHarness();

    const updated = await updateInlinePasswordGeneratorOptions(generatorService, accountService, {
      uppercase: false,
      lowercase: false,
      number: false,
      special: false,
    });

    expect(updated.lowercase).toBe(true);
  });

  it("waits for asynchronous subject persistence before resolving mode changes", async () => {
    const { accountService, generatorService, preferences$ } = createHarness();
    const asyncPreferencesSubject = Object.assign(preferences$.asObservable(), {
      next: (value: CredentialPreference) => {
        setTimeout(() => preferences$.next(value), 25);
      },
    });
    generatorService.preferences.mockReturnValue(asyncPreferencesSubject as any);

    const updated = await updateInlinePasswordGeneratorOptions(generatorService, accountService, {
      mode: "passphrase",
    });

    expect(updated.mode).toBe("passphrase");
  });
});
