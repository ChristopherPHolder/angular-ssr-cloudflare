import { DOCUMENT } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';

@Component({
  selector: 'ui-dark-mode-toggle',
  template: `
    <div class="dark-mode-toggle">
      <button aria-label="Enable dark mode" type="button" class="light" (click)="setChecked(true)">
        ☀
      </button>

      <span class="toggle">
        <input
          class="toggle-track"
          type="checkbox"
          id="dark-mode"
          [checked]="!isLightTheme()"
          (change)="setChecked(!isLightTheme())"
        />
        <label style="color: transparent" for="dark-mode"> Toggle Switch </label>
      </span>

      <button aria-label="Disable dark mode" type="button" class="dark" (click)="setChecked(false)">
        ☾
      </button>
    </div>
  `,
  styleUrl: 'dark-mode-toggle.component.scss',
})
/**
 * Switches the page between the light and dark theme.
 *
 * The theme is a `light` or `dark` class on `<body>`, which the design tokens
 * in `ui/token/_dark-light-mode.scss` key off. The effect also runs during
 * SSR, so the server-rendered page already carries `class="dark"` and the
 * first paint is themed before the app hydrates.
 */
export class DarkModeToggleComponent {
  private readonly document = inject(DOCUMENT);

  /**
   * Dark is the default, since the cinematic theme is designed dark-first.
   * The choice is not persisted between visits.
   */
  readonly isLightTheme = signal(false);

  constructor() {
    effect(() => this.toggleTheme(this.isLightTheme()));
  }

  private toggleTheme(isLightTheme: boolean): void {
    if (isLightTheme) {
      this.document.body.classList.remove('dark');
      this.document.body.classList.add('light');
    } else {
      this.document.body.classList.add('dark');
      this.document.body.classList.remove('light');
    }
  }

  setChecked(isLightTheme: boolean): void {
    this.isLightTheme.set(isLightTheme);
  }
}
