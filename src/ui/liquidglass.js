// «Жидкое стекло 6»: ЭТАП 1 — заглушка (живого SVG-преломления больше нет; объём — CSS, glass-volume.css).
import { normStrength } from './glassutil.js';
let strength = 'normal';
export const refractSupported = () => true;
export const devClass = () => 'normal';
export const setRefractStrength = (v) => { strength = normStrength(v); };
export const setRefractWish = () => {};
export const setRefract = () => {};
export const refractStatus = () => ({ on: false, reason: 'этап 1', count: 0, class: 'normal', strength });
