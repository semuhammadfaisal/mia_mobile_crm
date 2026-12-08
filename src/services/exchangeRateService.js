const Settings = require('../models/Settings');
const AppError = require('../utils/AppError');

const PROVIDER_URL = 'https://open.er-api.com/v6/latest/MYR';
const CACHE_MS = 12 * 60 * 60 * 1000;

async function storedRate() {
  const settings = await Settings.findOneAndUpdate(
    { singletonKey: 'business' },
    { $setOnInsert: { singletonKey: 'business' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return { settings, exchange: settings.exchangeRate || {} };
}

async function latest({ force = false } = {}) {
  const { settings, exchange } = await storedRate();
  const updatedAt = exchange.updatedAt ? new Date(exchange.updatedAt).getTime() : 0;
  if (!force && exchange.myrToPkr > 0 && Date.now() - updatedAt < CACHE_MS) return exchange;
  try {
    const response = await fetch(PROVIDER_URL, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error(`Rate provider returned ${response.status}`);
    const data = await response.json();
    const rate = Number(data?.rates?.PKR);
    if (data?.result !== 'success' || !Number.isFinite(rate) || rate <= 0) throw new Error('Rate provider returned an invalid MYR/PKR rate');
    settings.exchangeRate = {
      myrToPkr: rate,
      source: 'ExchangeRate-API',
      updatedAt: data.time_last_update_unix ? new Date(data.time_last_update_unix * 1000) : new Date(),
      nextUpdateAt: data.time_next_update_unix ? new Date(data.time_next_update_unix * 1000) : undefined
    };
    await settings.save();
    return settings.exchangeRate;
  } catch (error) {
    if (exchange.myrToPkr > 0) { const cached = exchange.toObject ? exchange.toObject() : exchange; return { ...cached, stale: true }; }
    throw new AppError('Live MYR/PKR rate is temporarily unavailable. Enter the rate manually and try again.', 503, 'EXCHANGE_RATE_UNAVAILABLE');
  }
}

module.exports = { latest, PROVIDER_URL };
