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
    id: 'yellow',
    label: 'Yellow',
    swatch: 'bg-[#FBE158]',
    parchmentBg: 'bg-[#FEF4B8]/95',
    nightBg: 'bg-[#E5C52C]/28',
    border: 'border-[#E5C52C]/70',
  },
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
    id: 'orange',
    label: 'Orange',
    swatch: 'bg-[#F59542]',
    parchmentBg: 'bg-[#FDE2C8]/92',
    nightBg: 'bg-[#E07A22]/26',
    border: 'border-[#E07A22]/65',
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
    id: 'coral',
    label: 'Coral',
    swatch: 'bg-[#F27D72]',
    parchmentBg: 'bg-[#FCE0DC]/92',
    nightBg: 'bg-[#D96055]/26',
    border: 'border-[#D96055]/65',
  },
  {
    id: 'red',
    label: 'Red',
    swatch: 'bg-[#DF5353]',
    parchmentBg: 'bg-[#FAD9D9]/92',
    nightBg: 'bg-[#C93B3B]/28',
    border: 'border-[#C93B3B]/65',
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
    id: 'pink',
    label: 'Pink',
    swatch: 'bg-[#F08FC0]',
    parchmentBg: 'bg-[#FDE2F0]/92',
    nightBg: 'bg-[#D66EA4]/28',
    border: 'border-[#D66EA4]/65',
  },
  {
    id: 'magenta',
    label: 'Magenta',
    swatch: 'bg-[#C95AA8]',
    parchmentBg: 'bg-[#F4D9EC]/92',
    nightBg: 'bg-[#B04590]/28',
    border: 'border-[#B04590]/65',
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
    id: 'purple',
    label: 'Purple',
    swatch: 'bg-[#9B6BD6]',
    parchmentBg: 'bg-[#EAE0F8]/92',
    nightBg: 'bg-[#8354C0]/28',
    border: 'border-[#8354C0]/65',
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
    id: 'navy',
    label: 'Navy',
    swatch: 'bg-[#48629B]',
    parchmentBg: 'bg-[#DCE3F2]/92',
    nightBg: 'bg-[#4A68AA]/30',
    border: 'border-[#4A68AA]/70',
  },
  {
    id: 'blue',
    label: 'Blue',
    swatch: 'bg-[#5A97E6]',
    parchmentBg: 'bg-[#DCEBFC]/92',
    nightBg: 'bg-[#3F7ED1]/28',
    border: 'border-[#3F7ED1]/65',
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
    id: 'aqua',
    label: 'Aqua',
    swatch: 'bg-[#4CC9C9]',
    parchmentBg: 'bg-[#D6F5F5]/92',
    nightBg: 'bg-[#2FA8A8]/26',
    border: 'border-[#2FA8A8]/65',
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
    id: 'mint',
    label: 'Mint',
    swatch: 'bg-[#6ED4A5]',
    parchmentBg: 'bg-[#D8F5E7]/92',
    nightBg: 'bg-[#3EA878]/26',
    border: 'border-[#3EA878]/65',
  },
  {
    id: 'green',
    label: 'Green',
    swatch: 'bg-[#56B36B]',
    parchmentBg: 'bg-[#D8F1DE]/92',
    nightBg: 'bg-[#3B9150]/28',
    border: 'border-[#3B9150]/65',
  },
  {
    id: 'lime',
    label: 'Lime',
    swatch: 'bg-[#A6D658]',
    parchmentBg: 'bg-[#EAF6D4]/92',
    nightBg: 'bg-[#7CAE2E]/28',
    border: 'border-[#7CAE2E]/65',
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
    id: 'olive',
    label: 'Olive',
    swatch: 'bg-[#9CA663]',
    parchmentBg: 'bg-[#EAEED8]/92',
    nightBg: 'bg-[#7E8846]/28',
    border: 'border-[#7E8846]/65',
  },
  {
    id: 'brown',
    label: 'Brown',
    swatch: 'bg-[#9C7656]',
    parchmentBg: 'bg-[#EBE0D6]/92',
    nightBg: 'bg-[#8B6443]/30',
    border: 'border-[#8B6443]/65',
  },
  {
    id: 'stone',
    label: 'Stone',
    swatch: 'bg-[#B3ACA1]',
    parchmentBg: 'bg-[#E8E4DC]/95',
    nightBg: 'bg-[#8D8579]/28',
    border: 'border-[#8D8579]/65',
  },
  {
    id: 'gray',
    label: 'Gray',
    swatch: 'bg-[#9AA2AC]',
    parchmentBg: 'bg-[#E6E9ED]/95',
    nightBg: 'bg-[#7D8794]/30',
    border: 'border-[#7D8794]/65',
  },
];

export const FONT_SIZE_ORDER: BibleFontSize[] = ['sm', 'md', 'lg', 'xl'];

export const FONT_SIZE_CLASSES: Record<BibleFontSize, string> = {
  sm: 'text-[15.5px] leading-[1.82]',
  md: 'text-[17px] leading-[1.88]',
  lg: 'text-[19px] leading-[1.9]',
  xl: 'text-[21.5px] leading-[1.92]',
};

export const FONT_SIZE_ONLY_CLASSES: Record<BibleFontSize, string> = {
  sm: 'text-[15.5px]',
  md: 'text-[17px]',
  lg: 'text-[19px]',
  xl: 'text-[21.5px]',
};

export const LINE_SPACING_CLASSES: Record<'compact' | 'comfortable' | 'relaxed', string> = {
  compact: 'leading-[1.52]',
  comfortable: 'leading-[1.85]',
  relaxed: 'leading-[2.15]',
};

export function getHighlightMeta(color: HighlightColor | undefined): HighlightOption | null {
  return HIGHLIGHT_OPTIONS.find((item) => item.id === color) ?? null;
}

export const OFFICIAL_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg';
