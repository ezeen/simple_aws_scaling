// src/config/theme.ts

const theme = {
  colors: {
    // Primary palette - Deep navy and electric blue
    primary: '#0066FF',
    primaryDark: '#0052CC',
    primaryLight: '#3D8FFF',
    
    // Background colors - Deep, sophisticated
    background: '#0A0E27',
    backgroundSecondary: '#141B3D',
    backgroundTertiary: '#1E2749',
    surface: '#232C54',
    
    // Accent colors
    accent: '#00F5FF', // Cyan
    accentWarm: '#FF6B9D', // Pink
    success: '#00E676',
    warning: '#FFD60A',
    error: '#FF3B30',
    
    // Text colors
    text: '#FFFFFF',
    textSecondary: '#B8C5D0',
    textTertiary: '#7B8794',
    textDisabled: '#4A5568',
    
    // Neutral colors
    white: '#FFFFFF',
    black: '#000000',
    border: '#2D3A5E',
    borderLight: '#3D4A6E',
    
    // Overlay
    overlay: 'rgba(10, 14, 39, 0.85)',
  },
  
  fonts: {
    sizes: {
      xs: 11,
      sm: 13,
      base: 15,
      lg: 17,
      xl: 20,
      '2xl': 24,
      '3xl': 30,
      '4xl': 36,
      '5xl': 48,
    },
    
    weights: {
      regular: '400' as const,
      medium: '500' as const,
      semibold: '600' as const,
      bold: '700' as const,
      extrabold: '800' as const,
    },
  },
  
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    '2xl': 48,
    '3xl': 64,
  },
  
  borderRadius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999,
  },
  
  shadows: {
    sm: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    md: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 4,
    },
    lg: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 16,
      elevation: 8,
    },
    glow: {
      shadowColor: '#0066FF',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.4,
      shadowRadius: 20,
      elevation: 10,
    },
  },
  
  animations: {
    fast: 150,
    normal: 250,
    slow: 400,
  },
} as const;

export default theme;
