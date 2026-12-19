import { useColorScheme } from 'react-native';

const light = { bg: '#F7F6F2', surface: '#FFFFFF', surface2: '#F0EEE8', text: '#1B1B1B', muted: '#6B6B6B', border: '#E4E1D8', primary: '#1B1B1B', onPrimary: '#FFFFFF',
  green: '#7FC8A9', blue: '#8EC5FF', yellow: '#F6D365', coral: '#E76F6F', lavender: '#C3B1E1', amber: '#F4A261' };
const dark: typeof light = { bg: '#121212', surface: '#1C1C1E', surface2: '#2A2A2D', text: '#F2F2F2', muted: '#A0A0A0', border: '#333336', primary: '#F2F2F2', onPrimary: '#121212',
  green: '#7FC8A9', blue: '#8EC5FF', yellow: '#F6D365', coral: '#E76F6F', lavender: '#C3B1E1', amber: '#F4A261' };
export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);
