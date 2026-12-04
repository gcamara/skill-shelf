/** The two looks of the app. There is no third: the page and the code follow the same one. */
export type ThemeName = 'dark' | 'light';

/** Where the person's pick is kept between runs. */
export const THEME_STORAGE_KEY = 'skill-shelf.theme';

/**
 * The theme to start in: the saved pick when it is one of the two, otherwise what the system asks for.
 *
 * @example startingTheme(null, true) // 'dark'
 */
export function startingTheme(saved: string | null, systemPrefersDark: boolean): ThemeName {
  if (saved === 'dark' || saved === 'light') return saved;
  return systemPrefersDark ? 'dark' : 'light';
}

/**
 * @example otherTheme('dark') // 'light'
 */
export function otherTheme(theme: ThemeName): ThemeName {
  return theme === 'dark' ? 'light' : 'dark';
}
