import { ChangeDetectionStrategy, Component, inject, input } from "@angular/core";

import { IconButtonModule } from "@bitwarden/components";

import { CustomPasswordSearchService } from "./password-search.service";

@Component({
  selector: "app-custom-password-search-toggle",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconButtonModule],
  template: `
    @if (variant() === "checkbox") {
      <label
        class="tw-flex tw-items-center tw-gap-2 tw-text-xs tw-cursor-pointer tw-select-none tw-py-0.5"
        [class.tw-text-main]="enabled()"
        [class.tw-text-muted]="!enabled()"
        data-testid="custom-password-search-toggle"
      >
        <input
          type="checkbox"
          class="tw-cursor-pointer tw-m-0"
          [checked]="enabled()"
          (change)="toggle()"
        />
        <i class="bwi bwi-key tw-text-xs" aria-hidden="true"></i>
        <span>Include passwords in search</span>
      </label>
    } @else {
      <button
        type="button"
        bitIconButton="bwi-key"
        [buttonType]="enabled() ? 'primary' : 'primaryGhost'"
        [label]="
          enabled() ? 'Searching passwords (click to turn off)' : 'Include passwords in search'
        "
        [attr.aria-pressed]="enabled()"
        data-testid="custom-password-search-toggle"
        (click)="toggle()"
      ></button>
    }
  `,
})
export class CustomPasswordSearchToggleComponent {
  private readonly passwordSearchService = inject(CustomPasswordSearchService);

  readonly variant = input<"icon" | "checkbox">("icon");

  protected readonly enabled = this.passwordSearchService.includePasswords;

  protected toggle(): void {
    this.passwordSearchService.toggle();
  }
}
