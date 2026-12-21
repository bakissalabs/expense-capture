import { useColorScheme } from 'react-native';

export interface Palette {
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  primary: string;
  onPrimary: string;
  danger: string;
  warning: string;
  warningSurface: string;
  success: string;
}

// Text colours meet WCAG AA (4.5:1) on both `background` and `surface`.
const light: Palette = {
  background: '#F4F5F7',
  surface: '#FFFFFF',
  text: '#16181D',
  muted: '#545B66',
  border: '#D5D9E0',
  primary: '#1F5FD1',
  onPrimary: '#FFFFFF',
  danger: '#B3261E',
  warning: '#7A4D00',
  warningSurface: '#FFF3D6',
  success: '#1B6B3A',
};

const dark: Palette = {
  background: '#0F1115',
  surface: '#1A1D23',
  text: '#ECEEF2',
  muted: '#A4ABB6',
  border: '#343A44',
  primary: '#8AB0FF',
  onPrimary: '#0F1115',
  danger: '#FF8A80',
  warning: '#FFD27A',
  warningSurface: '#3A2E12',
  success: '#7BD69A',
};

/**
 * Text in a navigation bar stops growing here, as in native bars: past it, a header button
 * no longer fits the bar. Content text has no limit but button labels.
 */
export const HEADER_MAX_SCALE = 1.4;

/**
 * A button label stops growing here: past it, one long word (`Enregistrer`) is wider than a
 * phone-wide button and breaks in the middle. Labels still wrap between words below it.
 */
export const BUTTON_MAX_SCALE = 2;

export function useTheme(): { dark: boolean; colors: Palette } {
  const scheme = useColorScheme();
  return scheme === 'dark' ? { dark: true, colors: dark } : { dark: false, colors: light };
}
