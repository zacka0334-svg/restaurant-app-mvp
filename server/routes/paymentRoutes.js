const express = require('express');
const { getPaymentModes, payWithEasypaisa, payWithJazzCash } = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.get('/modes', protect, getPaymentModes); // "test" or "sandbox" per wallet
router.post('/jazzcash', protect, payWithJazzCash);
router.post('/easypaisa', protect, payWithEasypaisa);

module.exports = router;
