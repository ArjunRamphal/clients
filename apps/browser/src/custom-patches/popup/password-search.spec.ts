import { TestBed } from "@angular/core/testing";
import { mock } from "jest-mock-extended";
import { BehaviorSubject, firstValueFrom } from "rxjs";

import { UserId } from "@bitwarden/common/types/guid";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { SearchService } from "@bitwarden/common/vault/abstractions/search.service";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { LoginView } from "@bitwarden/common/vault/models/view/login.view";
import { GlobalState, StateProvider } from "@bitwarden/state";

import {
  CustomPasswordSearchService,
  searchCiphersWithPasswordMatch,
} from "./password-search.service";

function makeCipher(id: string, name: string, password?: string, viewPassword = true): CipherView {
  const cipher = new CipherView();
  cipher.id = id;
  cipher.name = name;
  cipher.viewPassword = viewPassword;
  if (password !== undefined) {
    cipher.login = new LoginView();
    cipher.login.password = password;
  }
  return cipher;
}

describe("CustomPasswordSearchService", () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it("defaults to false and toggles both signal and observable", async () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(CustomPasswordSearchService);
    expect(service.includePasswords()).toBe(false);
    expect(await firstValueFrom(service.includePasswords$)).toBe(false);

    service.toggle();
    expect(service.includePasswords()).toBe(true);
    expect(await firstValueFrom(service.includePasswords$)).toBe(true);

    service.setEnabled(false);
    expect(service.includePasswords()).toBe(false);
    expect(await firstValueFrom(service.includePasswords$)).toBe(false);
  });

  it("restores and persists toggle state via StateProvider", async () => {
    const state$ = new BehaviorSubject<boolean | null>(true);
    const update = jest.fn(async (cb: (current: boolean | null) => boolean) => {
      const next = cb(state$.value);
      state$.next(next);
      return next;
    });
    const globalState = {
      state$: state$.asObservable(),
      update,
    } as unknown as GlobalState<boolean>;
    const stateProvider = mock<StateProvider>();
    stateProvider.getGlobal.mockReturnValue(globalState as any);

    TestBed.configureTestingModule({
      providers: [{ provide: StateProvider, useValue: stateProvider }],
    });

    const service = TestBed.inject(CustomPasswordSearchService);
    expect(service.includePasswords()).toBe(true);
    expect(await firstValueFrom(service.includePasswords$)).toBe(true);

    service.toggle();
    expect(service.includePasswords()).toBe(false);
    expect(update).toHaveBeenCalledTimes(1);
    expect(state$.value).toBe(false);
  });
});

describe("searchCiphersWithPasswordMatch", () => {
  const userId = "user-1" as UserId;

  it("does not decrypt all ciphers when includePasswords is false", async () => {
    const c1 = makeCipher("1", "GitHub", "Sup3rS3cret!");
    const searchService = mock<SearchService>();
    searchService.searchCiphers.mockResolvedValue([]);
    const cipherService = mock<CipherService>();

    const result = await searchCiphersWithPasswordMatch({
      userId,
      searchText: "Sup3r",
      ciphers: [c1],
      includePasswords: false,
      searchService,
      cipherService,
    });

    expect(result).toEqual([]);
    expect(cipherService.getAllDecrypted).not.toHaveBeenCalled();
  });

  it("does not decrypt all ciphers when searchText is empty", async () => {
    const c1 = makeCipher("1", "GitHub", "Sup3rS3cret!");
    const searchService = mock<SearchService>();
    searchService.searchCiphers.mockResolvedValue([c1]);
    const cipherService = mock<CipherService>();

    const result = await searchCiphersWithPasswordMatch({
      userId,
      searchText: "   ",
      ciphers: [c1],
      includePasswords: true,
      searchService,
      cipherService,
    });

    expect(result).toEqual([c1]);
    expect(cipherService.getAllDecrypted).not.toHaveBeenCalled();
  });

  it("unions password matches with base search results without duplicates", async () => {
    const nameMatch = makeCipher("1", "SecretApp", "other-pass");
    const passwordMatch = makeCipher("2", "GitHub", "MySecretPass!2026");
    const nonMatch = makeCipher("3", "Email", "unrelated");
    const filteredOut = makeCipher("4", "ArchivedFolderItem", "MySecretPass!2026");

    const searchService = mock<SearchService>();
    searchService.searchCiphers.mockResolvedValue([nameMatch]);

    const cipherService = mock<CipherService>();
    cipherService.getAllDecrypted.mockResolvedValue([
      nameMatch,
      passwordMatch,
      nonMatch,
      filteredOut,
    ]);

    const result = await searchCiphersWithPasswordMatch({
      userId,
      searchText: "secret",
      ciphers: [nameMatch, passwordMatch, nonMatch],
      includePasswords: true,
      searchService,
      cipherService,
    });

    // Returns nameMatch first, appends passwordMatch, and excludes filteredOut (not in ciphers)
    expect(result.map((c) => c.id)).toEqual(["1", "2"]);
  });

  it("supports case-insensitive multi-term matching on passphrases", async () => {
    const passphraseItem = makeCipher("1", "Bank", "Correct-Horse-Battery-Staple");
    const partialItem = makeCipher("2", "Other", "Correct-Horse-Only");

    const searchService = mock<SearchService>();
    searchService.searchCiphers.mockResolvedValue([]);

    const cipherService = mock<CipherService>();
    cipherService.getAllDecrypted.mockResolvedValue([passphraseItem, partialItem]);

    const result = await searchCiphersWithPasswordMatch({
      userId,
      searchText: "horse staple",
      ciphers: [passphraseItem, partialItem],
      includePasswords: true,
      searchService,
      cipherService,
    });

    expect(result.map((c) => c.id)).toEqual(["1"]);
  });

  it("skips ciphers where viewPassword is false", async () => {
    const hiddenOrgItem = makeCipher("1", "Prod DB", "HiddenOrgPassword123", false);
    const visibleItem = makeCipher("2", "Personal", "HiddenOrgPassword123", true);

    const searchService = mock<SearchService>();
    searchService.searchCiphers.mockResolvedValue([]);

    const cipherService = mock<CipherService>();
    cipherService.getAllDecrypted.mockResolvedValue([hiddenOrgItem, visibleItem]);

    const result = await searchCiphersWithPasswordMatch({
      userId,
      searchText: "HiddenOrgPassword",
      ciphers: [hiddenOrgItem, visibleItem],
      includePasswords: true,
      searchService,
      cipherService,
    });

    expect(result.map((c) => c.id)).toEqual(["2"]);
  });
});
