import { mock } from "jest-mock-extended";

import { PlatformUtilsService } from "@bitwarden/common/platform/abstractions/platform-utils.service";
import { GeneratedCredential } from "@bitwarden/generator-core";

import {
  copyGeneratedCredentialIfPassword,
  copyGeneratedPasswordToClipboard,
} from "./auto-copy-generated-password";

describe("auto-copy-generated-password", () => {
  let platformUtilsService: jest.Mocked<PlatformUtilsService>;

  beforeEach(() => {
    platformUtilsService = mock<PlatformUtilsService>();
  });

  describe("copyGeneratedPasswordToClipboard", () => {
    it("copies a non-empty password to the clipboard", () => {
      copyGeneratedPasswordToClipboard(platformUtilsService, "s3cur3-p@ss");

      expect(platformUtilsService.copyToClipboard).toHaveBeenCalledWith("s3cur3-p@ss", undefined);
    });

    it("forwards clipboard options when provided", () => {
      const options = { window: globalThis.window };
      copyGeneratedPasswordToClipboard(platformUtilsService, "s3cur3-p@ss", options);

      expect(platformUtilsService.copyToClipboard).toHaveBeenCalledWith("s3cur3-p@ss", options);
    });

    it.each([null, undefined, ""])("does nothing when password is %p", (value) => {
      copyGeneratedPasswordToClipboard(platformUtilsService, value);

      expect(platformUtilsService.copyToClipboard).not.toHaveBeenCalled();
    });
  });

  describe("copyGeneratedCredentialIfPassword", () => {
    it("copies when the generated credential category is password", () => {
      const generated = new GeneratedCredential(
        "correct-horse-battery-staple",
        "password",
        Date.now(),
      );

      copyGeneratedCredentialIfPassword(platformUtilsService, generated);

      expect(platformUtilsService.copyToClipboard).toHaveBeenCalledWith(
        "correct-horse-battery-staple",
        undefined,
      );
    });

    it("does not copy when the generated credential category is username or email", () => {
      const username = new GeneratedCredential("cooluser42", "username", Date.now());
      const email = new GeneratedCredential("test@example.com", "email", Date.now());

      copyGeneratedCredentialIfPassword(platformUtilsService, username);
      copyGeneratedCredentialIfPassword(platformUtilsService, email);

      expect(platformUtilsService.copyToClipboard).not.toHaveBeenCalled();
    });

    it("does nothing when generated credential is null or undefined", () => {
      copyGeneratedCredentialIfPassword(platformUtilsService, null);
      copyGeneratedCredentialIfPassword(platformUtilsService, undefined);

      expect(platformUtilsService.copyToClipboard).not.toHaveBeenCalled();
    });
  });
});
