import { Injectable, signal } from '@angular/core';
import { THEME_STORAGE_KEY, otherTheme, startingTheme, type ThemeName } from './theme-choice';

/**
 * Holds the theme and puts it on `<html data-theme>`, where styles.css turns it into a
 * `color-scheme` and every `light-dark()` token follows.
 *
 * @example inject(ThemeSwitch).toggle()
 */
@Injectable({ providedIn: 'root' })
export class ThemeSwitch {
  readonly theme = signal<ThemeName>(startingTheme(localStorage.getItem(THEME_STORAGE_KEY), matchMedia('(prefers-color-scheme: dark)').matches));

  constructor() {
    this.show(this.theme());
  }

  toggle(): void {
    const next = otherTheme(this.theme());
    localStorage.setItem(THEME_STORAGE_KEY, next);
    this.show(next);
  }

  private show(theme: ThemeName): void {
    this.theme.set(theme);
    document.documentElement.dataset['theme'] = theme;
  }
}
