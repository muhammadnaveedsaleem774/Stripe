const express = require('express');
const router = express.Router();
const paymentsController = require('../controllers/paymentsController');

router.post('/create-payment-intent', paymentsController.createPaymentIntent);

router.post('/confirm-payment', paymentsController.confirmPayment);

router.get('/order-status/:orderId', paymentsController.getOrderStatus);

router.post('/webhook', express.raw({ type: 'application/json' }), paymentsController.webhook);

module.exports = router;
