// Calm medical palette from the project file.
export const colors = {
  primary: '#00897B',
  primaryDark: '#00695C',
  primaryOnDark: '#4DB6AC', // the primary teal, lightened for dark backgrounds (camera)
  ink: '#14304A',
  muted: '#5B6B7A',
  surface: '#FFFFFF',
  background: '#F3F8F7',
  border: '#D5E3E1',
  danger: '#B3261E',
} as const;

export const resultColors = {
  no_signs: { bg: '#E3F4EE', fg: '#1B6B4F' },
  inconclusive: { bg: '#FFF4DC', fg: '#8A5A00' },
  attention: { bg: '#FDE7E5', fg: '#9A1C14' },
  unsupported: { bg: '#E8EEF3', fg: '#33475B' },
} as const;

export const radius = 14;
