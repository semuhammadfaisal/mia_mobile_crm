const router = require('express').Router();
const authorize = require('../middleware/authorize');

router.get('/', authorize('dashboard.view'), (req, res) => {
  res.render('guide/index', {
    title: 'User Guide Manual',
    breadcrumbs: [{ label: 'User Guide Manual' }]
  });
});

module.exports = router;
