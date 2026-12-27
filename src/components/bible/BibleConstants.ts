import type { BibleFontSize, HighlightColor } from '../../utils/bibleStudyStorage';

export interface HighlightOption {
  id: HighlightColor;
  label: string;
  swatch: string;
  parchmentBg: string;
  nightBg: string;
  border: string;
}

export const HIGHLIGHT_OPTIONS: HighlightOption[] = [
  {
    id: 'gold',
    label: 'Gold',
    swatch: 'bg-[#E9C963]',
    parchmentBg: 'bg-[#F8EBC0]/85',
    nightBg: 'bg-[#D4AF37]/24',
    border: 'border-[#D4AF37]/65',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatch: 'bg-[#E8A85C]',
    parchmentBg: 'bg-[#F9E3C6]/90',
    nightBg: 'bg-[#D9822B]/24',
    border: 'border-[#D9822B]/60',
  },
  {
    id: 'sage',
    label: 'Sage',
    swatch: 'bg-[#94B89B]',
    parchmentBg: 'bg-[#DFEFE2]/90',
    nightBg: 'bg-[#6F9F78]/24',
    border: 'border-[#6F9F78]/60',
  },
  {
    id: 'teal',
    label: 'Teal',
    swatch: 'bg-[#6EB3B0]',
    parchmentBg: 'bg-[#D7EFEE]/90',
    nightBg: 'bg-[#3D918D]/24',
    border: 'border-[#3D918D]/60',
  },
  {
    id: 'sky',
    label: 'Sky',
    swatch: 'bg-[#8FB5D1]',
    parchmentBg: 'bg-[#DDECF6]/90',
    nightBg: 'bg-[#5A92BD]/24',
    border: 'border-[#5A92BD]/60',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatch: 'bg-[#8C9BD4]',
    parchmentBg: 'bg-[#DFE4F6]/90',
    nightBg: 'bg-[#5C6EB5]/25',
    border: 'border-[#5C6EB5]/60',
  },
  {
    id: 'lavender',
    label: 'Lavender',
    swatch: 'bg-[#B79AD1]',
    parchmentBg: 'bg-[#ECE2F5]/90',
    nightBg: 'bg-[#8D68AE]/25',
    border: 'border-[#8D68AE]/60',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatch: 'bg-[#D5A1A8]',
    parchmentBg: 'bg-[#F4E1E4]/90',
    nightBg: 'bg-[#C47C87]/25',
    border: 'border-[#C47C87]/60',
  },
  {
    id: 'peach',
    label: 'Peach',
    swatch: 'bg-[#E5AD98]',
    parchmentBg: 'bg-[#F8E2D8]/90',
    nightBg: 'bg-[#C97B5D]/25',
    border: 'border-[#C97B5D]/60',
  },
  {
    id: 'stone',
    label: 'Stone',
    swatch: 'bg-[#B3ACA1]',
    parchmentBg: 'bg-[#E8E4DC]/95',
    nightBg: 'bg-[#8D8579]/28',
    border: 'border-[#8D8579]/65',
  },
];

export const FONT_SIZE_ORDER: BibleFontSize[] = ['sm', 'md', 'lg', 'xl'];

export const FONT_SIZE_CLASSES: Record<BibleFontSize, string> = {
  sm: 'text-[15.5px] leading-[1.82]',
  md: 'text-[17px] leading-[1.88]',
  lg: 'text-[19px] leading-[1.9]',
  xl: 'text-[21.5px] leading-[1.92]',
};

export function getHighlightMeta(color: HighlightColor | undefined): HighlightOption | null {
  return HIGHLIGHT_OPTIONS.find((item) => item.id === color) ?? null;
}

export const OFFICIAL_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg';
