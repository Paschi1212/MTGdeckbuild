// The site's line icons: one stroke, one corner style, drawn on a 24 grid.
const PATHS = {
  search: 'M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l5 5',
  arrow: 'M4 12h15M13 6l6 6-6 6',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
  pause: 'M9 5v14M15 5v14',
  play: 'M8 5l11 7-11 7z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  settings: 'M4 7h9.4M18.6 7H20M4 17h1.4M10.6 17H20M18.6 7a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0zM10.6 17a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6',
  close: 'M6 6l12 12M18 6 6 18',
  ai: 'M7 7h10v10H7zM10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5',
  home: 'M4 20.5V11c0-3 3.5-5.8 8-8 4.5 2.2 8 5 8 8v9.5zM9.5 20.5v-5c0-1.5 1-2.5 2.5-3.2 1.5.7 2.5 1.7 2.5 3.2v5',
  deckbox: 'M5 8h14v12H5zM5 8l2-4h10l2 4M10 12h4',
  binder: 'M5 3h13v18H5zM9 3v18M12 8h3.5M12 12h3.5',
  quill: 'M20 4c-6 1-11 6-13 13l-2 3M20 4c-1 5-4 9-9 11M9 13l-2 4',
  chat: 'M4 5h16v11h-9l-4.5 4V16H4zM8 9h8M8 12.5h5',
  crown: 'M4.5 19h15M5 15.5 3 7l5.2 3.8L12 4.5l3.8 6.3L21 7l-2 8.5z',
  more: 'M6 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM20 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0z',
  undo: 'M8 5 4 9l4 4M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
  swords: 'M4 4l11.5 11.5M20 4 8.5 15.5M13 18l5-5M11 18l-5-5M15.5 15.5 20 20M8.5 15.5 4 20',
  filter: 'M4 6.5h16M7 12h10M10 17.5h4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  clock: 'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7v5l3.5 2',
  die: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01'
}

export default function Icon({ name, size = 20, className = '' }) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
