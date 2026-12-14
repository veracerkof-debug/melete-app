// «Блокнот»: значки (линейные, 24×24, цвет — currentColor) и набор значков страниц. Только разметка, без логики.
const s = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';

export const I = {
  back: s('<path d="M15 5l-7 7 7 7"/>'),
  fwd: s('<path d="M9 5l7 7-7 7"/>'),
  plus: s('<path d="M12 5v14M5 12h14"/>'),
  more: s('<circle cx="5.5" cy="12" r="1.4" style="fill:currentColor;stroke:none"/><circle cx="12" cy="12" r="1.4" style="fill:currentColor;stroke:none"/><circle cx="18.5" cy="12" r="1.4" style="fill:currentColor;stroke:none"/>'),
  check: '<svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>',
  song: s('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  rec: s('<path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2"/>'),
  page: s('<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>'),
  date: s('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
  cmd: s('<path d="M15.5 4L8.5 20"/>'),
  kb: s('<path d="M7 10l5 5 5-5"/>'),
  trash: s('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7"/>'),
  menu: s('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  search: s('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  home: s('<path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6z"/><path d="M6 3.5v17M10 8.5h5.5M10 12h5.5"/>'),
  chev: s('<path d="M9 6l6 6-6 6"/>'),
  indent: s('<path d="M4 6h16M12 12h8M12 18h8M4 10l4 2-4 2z"/>'),
  outdent: s('<path d="M4 6h16M12 12h8M12 18h8M8 10l-4 2 4 2z"/>'),
  link: s('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  copy: s('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>'),
  pin: s('<path d="M9 4.5h6l-1 6 3 3.5H7l3-3.5zM12 14v6"/>'),
  pen: s('<path d="M5 19l1-4L16.5 4.5a1.8 1.8 0 0 1 2.5 2.5L8.5 17.5z"/>'),
  read: s('<path d="M4 6.5C6.5 5 9.5 5 12 6.5 14.5 5 17.5 5 20 6.5v11c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z"/><path d="M12 6.5v11"/>'),
  note: s('<path d="M7 3.5h10v17l-5-3.5-5 3.5z"/>'),
  bulb: s('<path d="M9.5 17h5M10 20h4M12 3.5a5.5 5.5 0 0 0-3 10.1V15h6v-1.4A5.5 5.5 0 0 0 12 3.5z"/>'),
  up: s('<path d="M7 14l5-5 5 5"/>'),
  down: s('<path d="M7 10l5 5 5-5"/>'),
  close: s('<path d="M6 6l12 12M18 6L6 18"/>'),
  card: s('<rect x="4" y="6" width="16" height="12" rx="3"/><path d="M8 10.5h8M8 14h5"/>'),
  table: s('<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M4 10h16M4 14.5h16M10 5v14"/>'),
  folder: s('<path d="M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h8A1.5 1.5 0 0 1 20.5 9.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>'),
  share: s('<path d="M12 15V4.5M8 8l4-4 4 4M5.5 12.5v6h13v-6"/>'),
  graph: s('<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="17.5" r="2.5"/><path d="M8.3 8.2l2.5 7M15.8 7.3l-2.7 8M8.5 6.8l7-.6"/>'),
  set: s('<path d="M4 6.5h11M4 11.5h11M4 16.5h7"/><path d="M17 18.5v-7l4-1v5.5"/><circle cx="15.5" cy="18.5" r="1.8"/>'),
  fit: s('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
};

// Значки страниц на выбор (первым — «по умолчанию», без значка)
export const EMOJI = ['🎸', '🎹', '🥁', '🎤', '🎵', '🎶', '🎼', '🎧', '🎷', '🎺', '🎻', '🪕', '📝', '📌', '📖', '🙏', '⭐', '🔥', '✅', '🎯', '💡', '📅', '🏆', '❤️', '🌿', '☀️', '🌙', '📎', '🔔', '🧩'];
