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
export class DarkModeToggleComponent {
  private readonly document = inject(DOCUMENT);
  readonly isLightTheme = signal(true);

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
