const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const Order = require('../models/order.js');

exports.createPaymentIntent = async (req, res) => {
  try {
    const { amount, currency, customerEmail, description } = req.body;

    const amt = Number(amount);
    if (!Number.isFinite(amt) || !Number.isInteger(amt) || amt <= 0) {
      return res.status(400).json({ error: 'Invalid amount. Must be integer cents > 0.' });
    }
    const curr = (currency || 'usd').toLowerCase();
    if (curr !== 'usd') {
      return res.status(400).json({ error: 'Unsupported currency.' });
    }
    if (!customerEmail) {
      return res.status(400).json({ error: 'Customer email is required.' });
    }

    const order = new Order({
      orderId: 'ORD_' + Date.now(),
      amount: amount,
      currency: currency || 'usd',
      customerEmail: customerEmail,
      description: description || 'Product Purchase'
    });

    await order.save();

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amt,
      currency: curr,
      metadata: {
        orderId: order.orderId,
        customerEmail: customerEmail
      },
      description: description || 'Product Purchase',
      payment_method_types: ['card'],
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      orderId: order.orderId,
      paymentIntentId: paymentIntent.id
    });

  } catch (error) {
    console.error('Error creating payment intent:', error);
    res.status(500).json({ error: error.message });
  }
};

exports.confirmPayment = async (req, res) => {
  try {
    const { paymentIntentId, orderId } = req.body;

    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (paymentIntent.status === 'succeeded') {
      await Order.findOneAndUpdate(
        { orderId: orderId },
        {
          status: 'paid',
          stripePaymentIntentId: paymentIntentId
        }
      );

      res.json({
        success: true,
        message: 'Payment confirmed successfully',
        paymentIntent: paymentIntent
      });
    } else {
      res.status(400).json({
        success: false,
        error: 'Payment not successful'
      });
    }

  } catch (error) {
    console.error('Error confirming payment:', error);
    res.status(500).json({ error: error.message });
  }
};

exports.getOrderStatus = async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.orderId });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(order);
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ error: error.message });
  }
};

exports.webhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.log(`Webhook signature verification failed.`, err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  switch (event.type) {
    case 'payment_intent.succeeded': {
      const paymentIntent = event.data.object;
      console.log('PaymentIntent was successful!');
      await Order.findOneAndUpdate(
        { stripePaymentIntentId: paymentIntent.id },
        { status: 'paid' }
      );
      break;
    }
    case 'payment_intent.payment_failed': {
      const failedPaymentIntent = event.data.object;
      console.log('PaymentIntent failed!');
      await Order.findOneAndUpdate(
        { stripePaymentIntentId: failedPaymentIntent.id },
        { status: 'failed' }
      );
      break;
    }
    default: {
      console.log(`Unhandled event type ${event.type}`);
    }
  }

  res.json({ received: true });
};

