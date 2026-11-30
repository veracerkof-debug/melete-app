// Новое пустое устройство (свежая установка на компьютере) принимает профиль и настройки рабочего, а не затирает их стартовыми
import { describe, it, expect } from 'vitest';
import { applyParts } from '../src/core/backupparts.js';
import { stampSettings, pickSettings } from '../src/core/settingssync.js';

const phone = () => { const S = { profile: { name: 'Ким', instruments: ['guitar'], level: 'pro', priorHours: 6000, at: 100 }, theme: 'dark', home: 'x', updatedAt: 100 }; stampSettings(S, 100); return { songs: [{ id: 's1', title: 'A', updatedAt: 50 }], sessions: [{ id: 'a', min: 30, updatedAt: 60 }], settings: S, updatedAt: 100 }; };
const pcNew = () => { const S = { profile: { name: 'Ким', instruments: ['guitar'], level: 'beginner', at: 900 }, theme: 'light', updatedAt: 900 }; stampSettings(S, 900); return { songs: [], sessions: [], settings: S, updatedAt: 900 }; };
const wire = (st) => ({ settings: { profile: st.settings.profile, updatedAt: st.settings.updatedAt }, songs: st.songs, sessions: st.sessions, sset: pickSettings(st.settings), updatedAt: st.updatedAt });

describe('пустое новое устройство принимает рабочее', () => {
  it('уровень и настройки берутся с телефона, хотя на компьютере они «новее»', () => {
    const out = applyParts(pcNew(), wire(phone()), ['songs', 'profile', 'settings'], { fresh: true, now: 1000 });
    expect(out.settings.profile.level).toBe('pro');
    expect(out.settings.theme).toBe('dark');
    expect(out.sessions).toHaveLength(1);
  });
  it('рабочий телефон не принимает стартовое с нового пустого компьютера', () => {
    const out = applyParts(phone(), wire(pcNew()), ['songs', 'profile', 'settings'], { fresh: true, now: 1000 });
    expect(out.settings.profile.level).toBe('pro');
    expect(out.settings.theme).toBe('dark');
  });
});
