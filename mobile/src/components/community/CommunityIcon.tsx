import { createElement } from 'react';
import { Platform, Text } from 'react-native';

export type CommunityIconName =
  | 'dashboard'
  | 'feed'
  | 'nearby'
  | 'report'
  | 'reports'
  | 'bell'
  | 'user'
  | 'photo'
  | 'pin'
  | 'search'
  | 'sliders'
  | 'share'
  | 'arrowRight'
  | 'globe'
  | 'logout'
  | 'menu'
  | 'close'
  | 'sparkles'
  | 'dots'
  | 'refresh'
  | 'chevronLeft'
  | 'chevronRight';

const WEB_PATHS: Record<CommunityIconName, string[]> = {
  dashboard: [
    'M3 3h7v9H3z',
    'M14 3h7v5h-7z',
    'M14 12h7v9h-7z',
    'M3 16h7v5H3z',
  ],
  feed: [
    'M4 11a9 9 0 0 1 9 9',
    'M4 4a16 16 0 0 1 16 16',
    'M5 19a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  ],
  nearby: [
    'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z',
    'M12 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  ],
  report: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'],
  reports: [
    'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z',
    'M14 2v4a2 2 0 0 0 2 2h4',
    'M10 13H8',
    'M16 17H8',
  ],
  bell: [
    'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9',
    'M10.3 21a1.94 1.94 0 0 0 3.4 0',
  ],
  user: [
    'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2',
    'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  ],
  photo: [
    'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z',
    'M12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  ],
  pin: [
    'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z',
    'M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  ],
  search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'm21 21-4.3-4.3'],
  sliders: [
    'M4 21v-7',
    'M4 10V3',
    'M12 21v-9',
    'M12 8V3',
    'M20 21v-5',
    'M20 12V3',
    'M2 14h4',
    'M10 8h4',
    'M18 16h4',
  ],
  share: [
    'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'm8.59 13.51 6.83 3.98',
    'm15.41 6.51-6.82 3.98',
  ],
  arrowRight: ['M5 12h14', 'm12 5 7 7-7 7'],
  globe: [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
    'M2 12h20',
    'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
  ],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
  menu: ['M4 12h16', 'M4 6h16', 'M4 18h16'],
  close: ['M18 6 6 18', 'm6 6 12 12'],
  sparkles: [
    'm12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z',
  ],
  dots: ['M12 12h.01', 'M19 12h.01', 'M5 12h.01'],
  refresh: [
    'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8',
    'M21 3v5h-5',
    'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16',
    'M8 16H3v5',
  ],
  chevronLeft: ['m15 18-6-6 6-6'],
  chevronRight: ['m9 18 6-6-6-6'],
};

const NATIVE_FALLBACKS: Record<CommunityIconName, string> = {
  dashboard: '▤',
  feed: '◉',
  nearby: '◎',
  report: '✎',
  reports: '☰',
  bell: '◔',
  user: '○',
  photo: '⬚',
  pin: '⌖',
  search: '⌕',
  sliders: '⚙',
  share: '↗',
  arrowRight: '→',
  globe: '◐',
  logout: '↪',
  menu: '☰',
  close: '✕',
  sparkles: '✦',
  dots: '•••',
  refresh: '↻',
  chevronLeft: '‹',
  chevronRight: '›',
};

export function CommunityIcon({
  name,
  size = 16,
  color = 'currentColor',
}: {
  name: CommunityIconName;
  size?: number;
  color?: string;
}) {
  if (Platform.OS === 'web') {
    const paths = WEB_PATHS[name];
    return createElement(
      'svg',
      {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: color,
        strokeWidth: 1.75,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        style: { flexShrink: 0, display: 'inline-block' },
      },
      paths.map((d, index) => createElement('path', { key: `${name}-${index}`, d }))
    );
  }

  return (
    <Text style={{ fontSize: Math.max(12, size - 1), color }} accessibilityElementsHidden>
      {NATIVE_FALLBACKS[name]}
    </Text>
  );
}
