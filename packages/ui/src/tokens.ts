export const orbitDesignTokens = {
  colors: {
    bg: '#070A12',
    panel: 'rgba(15, 23, 42, 0.78)',
    panelStrong: '#101827',
    text: '#F3F7FF',
    muted: '#9AA8BD',
    brand: '#8B5CF6',
    accent: '#22D3EE',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#FB7185'
  },
  radii: { sm: 12, md: 16, lg: 22, xl: 28, full: 999 },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  shadow: '0 24px 80px rgba(0, 0, 0, 0.38)'
} as const;

export type OrbitTone = 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'danger';
