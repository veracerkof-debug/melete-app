// Состояние карточки устройства (core/devstate.js): в сети / не в сети / ждёт решения / ошибка связи, тип устройства,
// роль словом, строка синхронизации, плашки вверху экрана, частота опроса. Чистая логика без сети и DOM.
import { describe, it, expect } from 'vitest';
import { kindOfDevice, modelFromUA, ipOf, liveState, rolePill, syncLine, direction, pendingCards, pollGap, lastGood, LIVE_MS, POLL_HOT, HOT_WINDOW } from '../src/core/devstate.js';

const NOW = 1_000_000_000_000;
const probe = (ok, ago = 1000, reason = '') => ({ at: NOW - ago, ok, reason });

describe('тип устройства по названию', () => {
  it('телефон, планшет, компьютер', () => {
    expect(kindOfDevice('Honor MTN-NX1')).toBe('phone');
    expect(kindOfDevice('SM-A145F')).toBe('phone');
    expect(kindOfDevice('SM-X710')).toBe('tablet');
    expect(kindOfDevice('Galaxy Tab S9')).toBe('tablet');
    expect(kindOfDevice('Планшет кухня')).toBe('tablet');
    expect(kindOfDevice('Студия ПК')).toBe('pc');
    expect(kindOfDevice('Windows PC')).toBe('pc');
    expect(kindOfDevice('Компьютер')).toBe('pc');
    expect(kindOfDevice('')).toBe('phone');
  });
  it('модель из user agent', () => {
    expect(modelFromUA('Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36')).toBe('SM-A145F');
    expect(modelFromUA('Mozilla/5.0 (Linux; Android 13; MTN-NX1 Build/HONORMTN) AppleWebKit')).toBe('MTN-NX1');
    expect(modelFromUA('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit')).toBe(''); // обезличенный «K» — не модель
    expect(modelFromUA('Mozilla/5.0 (X11; Linux x86_64) Chrome')).toBe('');
    expect(modelFromUA(undefined)).toBe('');
  });
  it('адрес без схемы и порта', () => {
    expect(ipOf('https://192.168.1.101:53329')).toBe('192.168.1.101');
    expect(ipOf('')).toBe('');
  });
});

describe('liveState: одна строка — точка и слова', () => {
  it('проверка /hello удалась недавно — «в сети» (зелёная)', () => {
    const s = liveState({ probe: probe(true), addr: 'https://192.168.1.101:53329', now: NOW, status: { id: 'old' } });
    expect(s).toMatchObject({ id: 'online', dot: 'green', ip: '192.168.1.101' });
  });
  it('проверка не удалась, обмена давно не было — «не в сети» (серая), с временем последнего успеха', () => {
    const last = NOW - 5 * 60000;
    const s = liveState({ probe: probe(false, 2000, 'unreachable'), last, addr: 'https://192.168.1.101:53329', now: NOW, status: { id: 'old' } });
    expect(s).toMatchObject({ id: 'offline', dot: 'gray', at: last });
  });
  it('проверка ещё не делалась, обмена не было — серая «проверка»; после неё — просто «не в сети»', () => {
    expect(liveState({ addr: 'https://192.168.1.101:53329', now: NOW })).toMatchObject({ id: 'offline', why: 'check' });
    expect(liveState({ probe: probe(false, 1000, 'unreachable'), addr: 'https://192.168.1.101:53329', now: NOW })).toMatchObject({ id: 'offline', why: '' });
  });
  it('старая успешная проверка не держит «в сети»', () => {
    const s = liveState({ probe: probe(true, LIVE_MS + 5000), addr: 'x', now: NOW, status: { id: 'ok' } });
    expect(s.id).toBe('offline');
  });
  it('ждёт решения (жёлтая) — важнее связи: и у принимающего, и у подключившегося', () => {
    for (const x of [{ istate: 'decide' }, { istate: 'offered' }, { istate: 'change' }, { ostate: 'waiting' }, { ostate: 'answer' }, { ostate: 'change' }]) {
      expect(liveState({ ...x, probe: probe(true), now: NOW })).toMatchObject({ id: 'waiting', dot: 'yellow' });
    }
    expect(liveState({ istate: 'active', ostate: 'active', probe: probe(true), now: NOW }).id).toBe('online');
  });
  it('ошибка связи (красная): ключ, отпечаток, адрес устарел; «нет ответа» — не ошибка', () => {
    expect(liveState({ stale: true, now: NOW })).toMatchObject({ id: 'error', dot: 'red', why: 'stale' });
    expect(liveState({ probe: probe(false, 1000, 'pin'), now: NOW })).toMatchObject({ id: 'error', why: 'pin' });
    expect(liveState({ status: { id: 'down', reason: 'key' }, now: NOW })).toMatchObject({ id: 'error', why: 'key' });
    expect(liveState({ status: { id: 'down', reason: 'unreachable' }, probe: probe(false, 1000, 'unreachable'), now: NOW })).toMatchObject({ id: 'offline' });
  });
  it('входящее без ответного канала: нет адреса для проверки — по тому, когда оно обращалось само', () => {
    expect(liveState({ lastSeen: NOW - 20000, addr: '', direct: false, now: NOW }).id).toBe('online');
    const off = liveState({ lastSeen: NOW - 20 * 60000, addr: '', direct: false, now: NOW });
    expect(off).toMatchObject({ id: 'offline', at: NOW - 20 * 60000 });
  });
  it('lastGood — самое позднее из успехов', () => {
    expect(lastGood({ last: 5, okAt: 9, lastSeen: 7, probe: { ok: false, at: 100 } })).toBe(9);
    expect(lastGood({ probe: { ok: true, at: 100 } })).toBe(100);
    expect(lastGood()).toBe(0);
  });
});

describe('роль словом, синхронизация, направление', () => {
  it('таблетка роли: ждёт решения — жёлтая, моё устройство — своя, остальные — спокойные', () => {
    expect(rolePill({ entry: { role: 'pending' } })).toEqual({ id: 'pending', tone: 'warn' });
    expect(rolePill({ entry: { myRole: 'own' } })).toMatchObject({ id: 'own', tone: 'own' });
    expect(rolePill({ entry: { role: 'receive' } })).toMatchObject({ id: 'receive', tone: 'calm' });
    expect(rolePill({ entry: { role: 'view' } }).id).toBe('view');
    expect(rolePill({ entry: { role: 'own' }, istate: 'offered' })).toEqual({ id: 'pending', tone: 'warn' });
    expect(rolePill({ entry: { myRole: 'own' }, ostate: 'waiting' }).id).toBe('pending');
  });
  it('строка синхронизации: «ещё не» / «когда и сколько»', () => {
    expect(syncLine({ out: true })).toEqual({ kind: 'never' });
    expect(syncLine({ out: true, syn: { at: 5, songs: 116, sessions: 197 } })).toEqual({ kind: 'done', at: 5, songs: 116, sessions: 197 });
    expect(syncLine({ out: true, last: 9 })).toEqual({ kind: 'done', at: 9, songs: -1, sessions: -1 });
    expect(syncLine({ out: false })).toEqual({ kind: 'none' });
  });
  it('направление связи', () => {
    expect(direction({ out: true, hasPeer: true })).toBe('both');
    expect(direction({ out: true })).toBe('out');
    expect(direction({ out: false })).toBe('in');
  });
});

describe('плашки вверху и частота опроса', () => {
  it('сначала то, что ждёт решения этого человека (в порядке списка), потом ожидание другого устройства', () => {
    const l = [{ id: 'a', ostate: 'waiting' }, { id: 'b', istate: 'decide' }, { id: 'c', ostate: 'answer' }, { id: 'd', istate: 'offered' }, { id: 'e', ostate: 'active' }];
    expect(pendingCards(l)).toEqual([{ kind: 'decide', id: 'b' }, { kind: 'answer', id: 'c' }, { kind: 'waiting', id: 'a' }, { kind: 'offered', id: 'd' }]);
    expect(pendingCards([])).toEqual([]);
  });
  it('опрос: часто, пока свежо или открыт экран; потом реже; спокойное — раз в десять минут', () => {
    expect(pollGap({ hot: true, since: NOW - 1000, now: NOW })).toBe(POLL_HOT);
    expect(pollGap({ hot: true, since: NOW - HOT_WINDOW - 1, now: NOW })).toBe(55000);
    expect(pollGap({ hot: true, since: NOW - HOT_WINDOW - 1, now: NOW, screen: true })).toBe(POLL_HOT);
    expect(pollGap({ hot: false, now: NOW })).toBe(600000);
  });
});
