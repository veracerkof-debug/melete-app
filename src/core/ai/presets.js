// Готовые подключения (слово автора 28.11.2026: «адреса и модели известны — зашить, чтобы выбирать, а не вводить»).
// Поставщик задаёт формат и адрес, модель — выбором из списка; свой вариант и ручной ввод остаются.
// Модели — от лёгкой к тяжёлой; def — выбор по умолчанию (золотая середина: умная, но недорогая; слово автора 28.11.2026). Названия моделей меняются у поставщиков: список — подсказка, любую другую модель можно вписать вручную. Без DOM.
export const PRESETS = [
  { id: 'openai', name: 'ChatGPT', co: 'OpenAI', tier: { fast: 'gpt-4o-mini', smart: 'gpt-4o', strong: 'gpt-4.1' }, format: 'openai', url: 'https://api.openai.com/v1', models: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4.1'], def: 'gpt-4o' },
  { id: 'claude', name: 'Claude', co: 'Anthropic', tier: { fast: 'claude-haiku-5-5', smart: 'claude-sonnet-5-5', strong: 'claude-opus-5-5' }, format: 'anthropic', url: 'https://api.anthropic.com', models: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'], def: 'claude-sonnet-5-5' },
  { id: 'gemini', name: 'Gemini', co: 'Google', tier: { fast: 'gemini-2.0-flash', smart: 'gemini-2.5-flash', strong: 'gemini-2.5-pro' }, format: 'openai', url: 'https://generativelanguage.googleapis.com/v1beta/openai', models: ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'], def: 'gemini-2.5-flash' },
  { id: 'deepseek', name: 'DeepSeek', co: 'DeepSeek', tier: { fast: 'deepseek-chat', strong: 'deepseek-reasoner' }, format: 'openai', url: 'https://api.deepseek.com', models: ['deepseek-chat', 'deepseek-reasoner'] },
  { id: 'mistral', name: 'Mistral', co: 'Mistral AI', tier: { fast: 'mistral-small-latest', strong: 'mistral-large-latest' }, format: 'openai', url: 'https://api.mistral.ai/v1', models: ['mistral-small-latest', 'mistral-large-latest'] },
  { id: 'groq', name: 'Groq', co: 'Groq', tier: { fast: 'llama-3.1-8b-instant', smart: 'llama-3.3-70b-versatile' }, format: 'openai', url: 'https://api.groq.com/openai/v1', models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] },
  { id: 'openrouter', name: 'OpenRouter', co: 'OpenRouter', tier: null, format: 'openai', url: 'https://openrouter.ai/api/v1', models: [] },
];
const norm = (u) => String(u || '').trim().replace(/\/+$/, '').toLowerCase();
// Поставщик по адресу агента (пусто — «свой»)
export const presetOf = (cfg) => PRESETS.find((p) => norm(p.url) === norm(cfg && cfg.url)) || null;

// Мастер подключения (слово автора 13.12.2026): модель выбирается словами «Быстрая / Умная / Мощная». tier — какая модель поставщика
// что значит (нет ключа — такой ступени у поставщика нет; у OpenRouter названия нет вовсе — модель вписывается). Без DOM.
export const TIERS = ['fast', 'smart', 'strong'];
export const tiersOf = (p) => (p && p.tier ? TIERS.filter((k) => p.tier[k]).map((k) => ({ id: k, model: p.tier[k] })) : []);
// Ступень модели у поставщика ('' — не из списка)
export const tierOfModel = (p, model) => (p && p.tier ? TIERS.find((k) => p.tier[k] === model) || '' : '');
// Ступень по умолчанию: та, чья модель — def (золотая середина), иначе «умная», иначе первая
export const defTier = (p) => { const l = tiersOf(p); return (l.find((x) => x.model === p.def) || l.find((x) => x.id === 'smart') || l[0] || { id: '' }).id; };
