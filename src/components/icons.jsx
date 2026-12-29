// One icon set: 24px grid, 1.75px stroke
const P = {
  home: <><path d="M3.5 11.5L12 4l8.5 7.5M16.5 7.8V4.8h2v4.7" /><path d="M5.5 10v9a1 1 0 0 0 1 1h3.7v-5h3.6v5h3.7a1 1 0 0 0 1-1v-9" /></>,
  workout: <><path d="M9 12h6" /><rect x="5.5" y="6.5" width="3.5" height="11" rx="1.2" /><rect x="15" y="6.5" width="3.5" height="11" rx="1.2" /><path d="M5.5 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h1.5M18.5 9H20a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-1.5" /></>,
  calendar: <><rect x="4" y="4.5" width="16" height="15.5" rx="2.5" /><path d="M4 9h16M8 12.7h.01M12 12.7h.01M16 12.7h.01M8 16.3h.01M12 16.3h.01M16 16.3h.01" /></>,
  stats: <path d="M4 4v14.5a1.5 1.5 0 0 0 1.5 1.5H20.5M7.5 14.5l3.5-4 3.5 3L20 7M15.8 7H20v4.2" />,
  profile: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="10" r="2.8" /><path d="M6.5 18.2c1-2.4 3-3.7 5.5-3.7s4.5 1.3 5.5 3.7" /></>,
  timer: <><circle cx="12" cy="13" r="7.500" /><path d="M12 13V9M9.500 2.500h5" /></>,
  note: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 11.500v6M9 14.500h6" />,
  check: <path d="M5 12.500l4.500 4.500L19 7" />,
  down: <path d="M6 9l6 6 6-6" />, left: <path d="M15 6l-6 6 6 6" />, right: <path d="M9 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />, plus: <path d="M12 5v14M5 12h14" />, info: <><circle cx="12" cy="12" r="8.500" /><path d="M12 11v5M12 8h.01" /></>,
  edit: <path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5" />,
  plates: <path d="M2.5 12H6M18 12h3.5M6 6v12M9.5 8.5v7M14.5 8.5v7M18 6v12M9.5 12h5" />,
  dots: <><circle cx="12" cy="5" r="1.300" fill="currentColor" /><circle cx="12" cy="12" r="1.300" fill="currentColor" /><circle cx="12" cy="19" r="1.300" fill="currentColor" /></>,
  medal: <><circle cx="12" cy="15" r="5.500" /><path d="M8.500 3l3.500 6.500L15.500 3M12 12.800v4.400M10.700 13.600l1.300-.8" /></>,
  refresh: <path d="M20 12a8 8 0 1 1-2.500-5.800M20 4v5h-5" />,
  swim: <path d="M3 16c2 0 2-2 4.500-2s2.500 2 4.500 2 2.500-2 4.500-2 2.500 2 4.500 2M3 20c2 0 2-2 4.500-2s2.500 2 4.500 2 2.500-2 4.500-2 2.500 2 4.500 2M7 11l5-4 4 4M17 6h.01" />,
  sauna: <path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2.500 1.500-3.500 2.500-5 .5 1.500 1 2 1.500 2.500C12 8 11 6 12 3z" />, stretch: <path d="M12 4h.01M6 20l4-7 4 7M4 11h16" />, cold: <path d="M12 3v18M4.500 7.500l15 9M19.500 7.500l-15 9" />,
  hydration: <path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z" />, mobility: <path d="M20 12a8 8 0 1 1-2.500-5.800M20 4v5h-5" />, breathing: <path d="M3 8h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 18h7" />, custom: <path d="M12 5v14M5 12h14" />,
  pulse: <path d="M3 12h4l2.500-6 4.500 12 2.500-6H21" />, strength: <><path d="M9 12h6" /><rect x="5.5" y="6.5" width="3.5" height="11" rx="1.2" /><rect x="15" y="6.5" width="3.5" height="11" rx="1.2" /><path d="M3 10v4M21 10v4" /></>,
  run: <><circle cx="14.500" cy="4.500" r="1.800" /><path d="M7 9.500l4-2 3 1.500-2.500 5 3.500 2.500v4.500M11.500 14L9.500 17.500H5M14 9l1.500 2.500H19" /></>, walk: <><circle cx="12.500" cy="4.500" r="1.800" /><path d="M12 8.500v5.500l3 3v4M12 14l-2.500 7M12 9l-3 2v3M12 9l2.500 2.500H17" /></>,
  bike: <><circle cx="6" cy="16" r="3.500" /><circle cx="18" cy="16" r="3.500" /><path d="M6 16l3.500-7h6L18 16M9.500 9l3 7H6M12.500 16l3-7M15.500 9l-.8-3H17M8.300 6.500h2.400" /></>,
}
export const Ico = ({ n, s = 22, w = 1.75 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
export const Box = ({ on, s = 16, round }) => <span className={'box' + (round ? ' round' : '') + (on ? ' on' : '')}>{on && <Ico n="check" s={s} w={3} />}</span>
