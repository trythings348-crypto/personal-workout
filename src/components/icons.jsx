// One icon set: 24px grid, 1.75px stroke
const P = {
  home: <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  workout: <path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" />,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  stats: <path d="M5 20v-7M12 20V4M19 20v-10" />,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c.6-3.8 3.6-6 7.5-6s6.900 2.200 7.500 6" /></>,
  timer: <><circle cx="12" cy="13" r="7.500" /><path d="M12 13V9M9.500 2.500h5" /></>,
  note: <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 11.500v6M9 14.500h6" />,
  check: <path d="M5 12.500l4.500 4.500L19 7" />,
  down: <path d="M6 9l6 6 6-6" />, left: <path d="M15 6l-6 6 6 6" />, right: <path d="M9 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />, plus: <path d="M12 5v14M5 12h14" />, info: <><circle cx="12" cy="12" r="8.500" /><path d="M12 11v5M12 8h.01" /></>,
  dots: <><circle cx="12" cy="5" r="1.300" fill="currentColor" /><circle cx="12" cy="12" r="1.300" fill="currentColor" /><circle cx="12" cy="19" r="1.300" fill="currentColor" /></>,
  medal: <><circle cx="12" cy="15" r="5.500" /><path d="M8.500 3l3.500 6.500L15.500 3M12 12.800v4.400M10.700 13.600l1.300-.8" /></>,
  refresh: <path d="M20 12a8 8 0 1 1-2.500-5.800M20 4v5h-5" />,
  swim: <path d="M3 16c2 0 2-2 4.500-2s2.500 2 4.500 2 2.500-2 4.500-2 2.500 2 4.500 2M3 20c2 0 2-2 4.500-2s2.500 2 4.500 2 2.500-2 4.500-2 2.500 2 4.500 2M7 11l5-4 4 4M17 6h.01" />,
  sauna: <path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2.500 1.500-3.500 2.500-5 .5 1.500 1 2 1.500 2.500C12 8 11 6 12 3z" />, stretch: <path d="M12 4h.01M6 20l4-7 4 7M4 11h16" />, cold: <path d="M12 3v18M4.500 7.500l15 9M19.500 7.500l-15 9" />,
  hydration: <path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z" />, mobility: <path d="M20 12a8 8 0 1 1-2.500-5.800M20 4v5h-5" />, breathing: <path d="M3 8h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 18h7" />, custom: <path d="M12 5v14M5 12h14" />,
}
export const Ico = ({ n, s = 22, w = 1.75 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
export const Box = ({ on, s = 16 }) => <span className={'box' + (on ? ' on' : '')}>{on && <Ico n="check" s={s} w={3} />}</span>
