const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/exchangeRateService');

router.get('/latest', asyncHandler(async (req, res) => {
  const rate = await service.latest({ force: req.query.force === 'true' });
  res.json({ currency: 'MYR', baseCurrency: 'PKR', rate: Number(rate.myrToPkr), source: rate.source, updatedAt: rate.updatedAt, nextUpdateAt: rate.nextUpdateAt, stale: !!rate.stale });
}));

module.exports = router;
