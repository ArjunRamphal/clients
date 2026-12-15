import { css } from "@emotion/css";
import { html } from "lit";

import { Theme, ThemeTypes } from "@bitwarden/common/platform/enums";

import { spacing, themes, typography } from "../autofill/content/components/constants/styles";
import { Refresh } from "../autofill/content/components/icons";
import {
  ColorizedPassword,
  ColorizedPasswordI18n,
} from "../autofill/content/components/inline-menu/colorized-password";
import { InlineMenuContainer } from "../autofill/content/components/inline-menu/container";
import { EventSecurity } from "../autofill/utils/event-security";

import {
  DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS,
  evaluatePasswordStrength,
  InlinePasswordGeneratorOptions,
  InlinePasswordGeneratorOptionsPatch,
  PasswordStrengthLevel,
} from "./inline-password-generator-options";

export type CustomInlinePasswordGeneratorProps = {
  password: string;
  theme: Theme;
  i18n: ColorizedPasswordI18n & {
    regeneratePassword: string;
  };
  options?: InlinePasswordGeneratorOptions;
  optionsOpen: boolean;
  copied: boolean;
  onFillPassword: (event: Event) => void;
  onCopyPassword: (event: Event) => void;
  onRefreshPassword: (event: Event) => void;
  onToggleOptions: () => void;
  onUpdateOptions: (patch: InlinePasswordGeneratorOptionsPatch) => void;
};

export function CustomInlinePasswordGenerator({
  password,
  theme,
  i18n,
  options = DEFAULT_INLINE_PASSWORD_GENERATOR_OPTIONS,
  optionsOpen,
  copied,
  onFillPassword,
  onCopyPassword,
  onRefreshPassword,
  onToggleOptions,
  onUpdateOptions,
}: CustomInlinePasswordGeneratorProps) {
  const t = themes[theme];
  const strength = evaluatePasswordStrength(password);

  const handleTrustedClick = (handler: (event: Event) => void) => (event: Event) => {
    if (EventSecurity.isEventTrusted(event)) {
      handler(event);
    }
  };

  const handleRangeChange =
    (field: "length" | "numWords") =>
    (event: Event): void => {
      if (!EventSecurity.isEventTrusted(event)) {
        return;
      }
      const value = Number((event.target as HTMLInputElement).value);
      if (!Number.isNaN(value)) {
        onUpdateOptions({ [field]: value });
      }
    };

  const handleToggleChange =
    (field: "special" | "uppercase" | "number" | "capitalize" | "includeNumber") =>
    (event: Event): void => {
      if (!EventSecurity.isEventTrusted(event)) {
        return;
      }
      const checked = (event.target as HTMLInputElement).checked;
      onUpdateOptions({ [field]: checked });
    };

  return InlineMenuContainer({
    theme,
    dataTestId: "inline-menu-password-generator",
    children: html`
      <div class=${rootStyles(theme)}>
        <div class=${headerRowStyles(theme)}>
          <span class=${headerTitleStyles(theme)}>Password Generator</span>
        </div>

        <div class=${bodyStyles}>
          <div class=${previewCardStyles(theme)}>
            <div class=${previewTopRowStyles}>
              <div class=${passwordBoxStyles}>${ColorizedPassword({ password, theme, i18n })}</div>
              <div class=${iconActionsStyles}>
                <button
                  type="button"
                  data-copy-generated-password
                  class=${iconButtonStyles(theme)}
                  title=${copied ? "Copied!" : "Copy password"}
                  aria-label=${copied ? "Copied" : "Copy password"}
                  @click=${handleTrustedClick(onCopyPassword)}
                >
                  ${copied ? checkIconSvg(t.success["600"]) : copyIconSvg(t.text.muted)}
                </button>
                <button
                  type="button"
                  data-refresh-generated-password
                  class=${iconButtonStyles(theme)}
                  title=${i18n.regeneratePassword}
                  aria-label=${i18n.regeneratePassword}
                  @click=${handleTrustedClick(onRefreshPassword)}
                >
                  ${Refresh({ theme, color: t.primary["600"] })}
                </button>
              </div>
            </div>

            <div class=${strengthRowStyles(theme, strength.level)}>
              ${shieldCheckSvg(getStrengthColor(theme, strength.level))}
              <span>${strength.label}</span>
            </div>
          </div>

          <button
            type="button"
            data-fill-generated-password
            class=${usePasswordButtonStyles(theme)}
            @click=${handleTrustedClick(onFillPassword)}
          >
            Use Password
          </button>

          <button
            type="button"
            class=${optionsToggleButtonStyles(theme)}
            aria-expanded=${String(optionsOpen)}
            @click=${handleTrustedClick(() => onToggleOptions())}
          >
            ${chevronSvg(t.text.main, optionsOpen)}
            <span>Options</span>
          </button>

          ${
            optionsOpen
              ? html`
                  <div class=${optionsPanelStyles(theme)}>
                    <div class=${segmentedControlStyles(theme)} role="tablist">
                      <button
                        type="button"
                        role="tab"
                        aria-selected=${String(options.mode === "password")}
                        class=${segmentButtonStyles(theme, options.mode === "password")}
                        @click=${handleTrustedClick(() => onUpdateOptions({ mode: "password" }))}
                      >
                        Characters
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected=${String(options.mode === "passphrase")}
                        class=${segmentButtonStyles(theme, options.mode === "passphrase")}
                        @click=${handleTrustedClick(() => onUpdateOptions({ mode: "passphrase" }))}
                      >
                        Words
                      </button>
                    </div>

                    ${
                    options.mode === "password"
                      ? html`
                          <div class=${sliderRowStyles(theme)}>
                            <span class=${optionLabelStyles(theme)}>Length</span>
                            <input
                              type="range"
                              min="5"
                              max="128"
                              .value=${String(options.length)}
                              class=${sliderInputStyles(theme)}
                              aria-label="Password length"
                              @input=${(event: Event) => {
                              const input = event.target as HTMLInputElement;
                              if (input.nextElementSibling) {
                                input.nextElementSibling.textContent = input.value;
                              }
                            }}
                              @change=${handleRangeChange("length")}
                            />
                            <span class=${sliderValueStyles(theme)}>${options.length}</span>
                          </div>

                          ${renderSwitchRow(
                          theme,
                          "Use symbols (@!$%&*)",
                          options.special,
                          handleToggleChange("special"),
                        )}
                          ${renderSwitchRow(
                          theme,
                          "Use capital letters (A-Z)",
                          options.uppercase,
                          handleToggleChange("uppercase"),
                        )}
                          ${renderSwitchRow(
                          theme,
                          "Use digits (0-9)",
                          options.number,
                          handleToggleChange("number"),
                        )}
                        `
                      : html`
                          <div class=${sliderRowStyles(theme)}>
                            <span class=${optionLabelStyles(theme)}>Words</span>
                            <input
                              type="range"
                              min="3"
                              max="20"
                              .value=${String(options.numWords)}
                              class=${sliderInputStyles(theme)}
                              aria-label="Number of words"
                              @input=${(event: Event) => {
                              const input = event.target as HTMLInputElement;
                              if (input.nextElementSibling) {
                                input.nextElementSibling.textContent = input.value;
                              }
                            }}
                              @change=${handleRangeChange("numWords")}
                            />
                            <span class=${sliderValueStyles(theme)}>${options.numWords}</span>
                          </div>

                          ${renderSwitchRow(
                          theme,
                          "Capitalize words",
                          options.capitalize,
                          handleToggleChange("capitalize"),
                        )}
                          ${renderSwitchRow(
                          theme,
                          "Include number",
                          options.includeNumber,
                          handleToggleChange("includeNumber"),
                        )}
                        `
                  }
                  </div>
                `
              : ""
          }
        </div>
      </div>
    `,
  });
}

function renderSwitchRow(
  theme: Theme,
  label: string,
  checked: boolean,
  onChange: (event: Event) => void,
) {
  return html`
    <label class=${switchRowStyles(theme)}>
      <span class=${optionLabelStyles(theme)}>${label}</span>
      <span class=${switchTrackStyles(theme, checked)}>
        <input type="checkbox" class=${switchInputStyles} .checked=${checked} @change=${onChange} />
        <span class=${switchThumbStyles(theme, checked)}></span>
      </span>
    </label>
  `;
}

function getStrengthColor(theme: Theme, level: PasswordStrengthLevel): string {
  const t = themes[theme];
  switch (level) {
    case "strong":
      return theme === ThemeTypes.Light ? "#0b6f15" : t.success["600"];
    case "good":
      return t.primary["600"];
    case "fair":
      return t.warning["600"];
    case "weak":
      return t.danger["600"];
  }
}

function copyIconSvg(color: string) {
  return html`
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5" y="5" width="8" height="9" rx="1.5" stroke=${color} stroke-width="1.4" />
      <path
        d="M3.5 11H3A1.5 1.5 0 0 1 1.5 9.5V3A1.5 1.5 0 0 1 3 1.5h5.5A1.5 1.5 0 0 1 10 3v.5"
        stroke=${color}
        stroke-width="1.4"
        stroke-linecap="round"
      />
    </svg>
  `;
}

function checkIconSvg(color: string) {
  return html`
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 8.5L6.5 11.5L12.5 4.5"
        stroke=${color}
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `;
}

function shieldCheckSvg(color: string) {
  return html`
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 1.5L2.5 3.75V7.75C2.5 11.15 4.85 13.95 8 14.75C11.15 13.95 13.5 11.15 13.5 7.75V3.75L8 1.5Z"
        fill=${color}
      />
      <path
        d="M5.6 8.1L7.2 9.7L10.6 6.2"
        stroke="#ffffff"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `;
}

function chevronSvg(color: string, open: boolean) {
  return html`
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      style=${`transform: rotate(${open ? "0deg" : "-90deg"}); transition: transform 0.15s ease;`}
    >
      <path
        d="M4 6L8 10L12 6"
        stroke=${color}
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `;
}

const rootStyles = (theme: Theme) => css`
  box-sizing: border-box;
  width: 100%;
  background-color: ${themes[theme].background.DEFAULT};
  color: ${themes[theme].text.main};
`;

const headerRowStyles = (theme: Theme) => css`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px ${spacing["3"]};
  border-bottom: 1px solid ${themes[theme].secondary["300"]};
`;

const headerTitleStyles = (theme: Theme) => css`
  ${typography.body2}
  font-weight: 600;
  color: ${themes[theme].text.main};
`;

const bodyStyles = css`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: ${spacing["3"]};
`;

const previewCardStyles = (theme: Theme) => css`
  display: flex;
  flex-direction: column;
  gap: ${spacing["1.5"]};
  padding: 10px;
  border-radius: 6px;
  background-color: ${themes[theme].background.alt};
  border: 1px solid ${themes[theme].secondary["100"]};
`;

const previewTopRowStyles = css`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${spacing["2"]};
`;

const passwordBoxStyles = css`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  word-break: break-all;
`;

const iconActionsStyles = css`
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
`;

const iconButtonStyles = (theme: Theme) => css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;

  &:hover {
    background-color: ${themes[theme].secondary["100"]};
  }

  &:focus-visible {
    outline: 2px solid ${themes[theme].primary["600"]};
    outline-offset: 1px;
  }

  > svg {
    width: 16px;
    height: 16px;
  }
`;

const strengthRowStyles = (theme: Theme, level: PasswordStrengthLevel) => css`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  color: ${getStrengthColor(theme, level)};
`;

const usePasswordButtonStyles = (theme: Theme) => css`
  width: 100%;
  padding: 9px 14px;
  border: none;
  border-radius: 9999px;
  background-color: ${themes[theme].primary["600"]};
  color: ${theme === ThemeTypes.Light ? "#ffffff" : themes[theme].text.contrast};
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease;

  &:hover {
    background-color: ${themes[theme].primary["700"]};
  }

  &:focus-visible {
    outline: 2px solid ${themes[theme].primary["600"]};
    outline-offset: 2px;
  }
`;

const optionsToggleButtonStyles = (theme: Theme) => css`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
  border: none;
  background: transparent;
  color: ${themes[theme].text.main};
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  align-self: flex-start;

  &:hover {
    color: ${themes[theme].primary["600"]};
  }
`;

const optionsPanelStyles = (theme: Theme) => css`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: ${spacing["1"]};
  border-top: 1px solid ${themes[theme].secondary["100"]};
`;

const segmentedControlStyles = (theme: Theme) => css`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px;
  padding: 3px;
  border-radius: 8px;
  background-color: ${themes[theme].background.alt};
  border: 1px solid ${themes[theme].secondary["100"]};
`;

const segmentButtonStyles = (theme: Theme, active: boolean) => css`
  padding: 6px 10px;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  font-weight: ${active ? "600" : "500"};
  cursor: pointer;
  background-color: ${active ? themes[theme].background.DEFAULT : "transparent"};
  color: ${active ? themes[theme].text.main : themes[theme].text.muted};
  box-shadow: ${active ? "0 1px 2px rgba(0, 0, 0, 0.12)" : "none"};
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
`;

const sliderRowStyles = (theme: Theme) => css`
  display: flex;
  align-items: center;
  gap: 10px;
  color: ${themes[theme].text.main};
`;

const sliderInputStyles = (theme: Theme) => css`
  flex: 1;
  min-width: 0;
  accent-color: ${themes[theme].primary["600"]};
  cursor: pointer;
`;

const sliderValueStyles = (theme: Theme) => css`
  min-width: 26px;
  text-align: right;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: ${themes[theme].text.main};
`;

const optionLabelStyles = (theme: Theme) => css`
  font-size: 13px;
  color: ${themes[theme].text.main};
`;

const switchRowStyles = (theme: Theme) => css`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${spacing["2"]};
  cursor: pointer;
  user-select: none;
  color: ${themes[theme].text.main};
`;

const switchInputStyles = css`
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
`;

const switchTrackStyles = (theme: Theme, checked: boolean) => css`
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 34px;
  height: 20px;
  border-radius: 9999px;
  flex-shrink: 0;
  background-color: ${checked ? themes[theme].primary["600"] : themes[theme].secondary["300"]};
  transition: background-color 0.15s ease;
`;

const switchThumbStyles = (theme: Theme, checked: boolean) => css`
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background-color: ${theme === ThemeTypes.Light ? "#ffffff" : themes[theme].background.DEFAULT};
  transform: translateX(${checked ? "16px" : "2px"});
  transition: transform 0.15s ease;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
`;
