import React, { useState, useEffect, useMemo } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import axios from 'axios';
import './Checkout.css';

const stripePromise = loadStripe('pk_test_51SIBjmINYwgOHY8i38T9uoqEw0IRrdGjkH7Uo02UVS7qH4WhjaKhBHr03wNcRbDTxsOFfB1ysZPVBI9tKyNyhd4Z00mXbK2f9b');

const ShopForm = () => {
  const stripe = useStripe();
  const elements = useElements();
  const [clientSecret, setClientSecret] = useState('');
  const [orderId, setOrderId] = useState('');
  const [loading, setLoading] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [error, setError] = useState('');
  const [orderStatus, setOrderStatus] = useState('pending');

  const products = [
    { id: 1, name: 'Quantum Data Drive', price: 12999, description: 'Encrypted petabyte storage' },
    { id: 2, name: 'AI Companion Subscription', price: 4999, description: 'Monthly personal AI assistant' },
    { id: 3, name: 'Holographic Display', price: 29999, description: 'Portable volumetric projector' },
    { id: 4, name: 'Neural Interface Kit', price: 15999, description: 'Gesture control headset' }
  ];

  const [cart, setCart] = useState([]);
  const [shipping, setShipping] = useState('standard');
  const [discountCode, setDiscountCode] = useState('');
  const [appliedCode, setAppliedCode] = useState('');

  const addToCart = (product) => {
    setClientSecret('');
    setCart((prev) => {
      const existing = prev.find((p) => p.id === product.id);
      if (existing) {
        return prev.map((p) => (p.id === product.id ? { ...p, quantity: p.quantity + 1 } : p));
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const updateQuantity = (id, delta) => {
    setClientSecret('');
    setCart((prev) => {
      return prev
        .map((p) => (p.id === id ? { ...p, quantity: Math.max(1, p.quantity + delta) } : p))
        .filter((p) => p.quantity > 0);
    });
  };

  const removeFromCart = (id) => {
    setClientSecret('');
    setCart((prev) => prev.filter((p) => p.id !== id));
  };

  const shippingCost = useMemo(() => {
    return shipping === 'express' ? 1500 : 500;
  }, [shipping]);

  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [cart]);

  const discountAmount = useMemo(() => {
    if (appliedCode === 'TECH10') return Math.round(subtotal * 0.1);
    if (appliedCode === 'FUTURE20') return subtotal >= 10000 ? Math.round(subtotal * 0.2) : 0;
    if (appliedCode === 'FREESHIP') return 0;
    return 0;
  }, [appliedCode, subtotal]);

  const tax = useMemo(() => {
    return Math.round((subtotal - discountAmount) * 0.085);
  }, [subtotal, discountAmount]);

  const total = useMemo(() => {
    const shipAdj = appliedCode === 'FREESHIP' ? 0 : shippingCost;
    return Math.max(0, subtotal - discountAmount) + tax + shipAdj;
  }, [subtotal, discountAmount, tax, shippingCost, appliedCode]);

  useEffect(() => {
    setClientSecret('');
  }, [total]);

  const applyDiscount = () => {
    const code = discountCode.trim().toUpperCase();
    if (['TECH10', 'FUTURE20', 'FREESHIP'].includes(code)) {
      setAppliedCode(code);
    } else {
      setAppliedCode('');
    }
  };

  const initializePayment = async () => {
    try {
      setLoading(true);
      setError('');
      const description = cart.map((c) => `${c.name} x${c.quantity}`).join(', ');
      const response = await axios.post('/api/payments/create-payment-intent', {
        amount: total,
        currency: 'usd',
        customerEmail: 'customer@example.com',
        description: description || 'Cart Purchase'
      });
      setClientSecret(response.data.clientSecret);
      setOrderId(response.data.orderId);
    } catch (err) {
      setError('Failed to initialize payment. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    if (!stripe || !elements) {
      setLoading(false);
      return;
    }
    const cardElement = elements.getElement(CardElement);
    const { error: stripeError, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
      payment_method: {
        card: cardElement,
        billing_details: { email: 'customer@example.com' },
      }
    });
    if (stripeError) {
      const pi = stripeError.payment_intent || stripeError.paymentIntent || null;
      const last = pi && pi.last_payment_error ? pi.last_payment_error : null;
      const decline = last && last.decline_code ? last.decline_code : null;
      const msg = last && last.message ? last.message : stripeError.message;
      setError(decline ? `${msg} (${decline})` : msg);
      setLoading(false);
    } else {
      if (paymentIntent.status === 'succeeded') {
        await axios.post('/api/payments/confirm-payment', {
          paymentIntentId: paymentIntent.id,
          orderId: orderId
        });
        setPaymentSuccess(true);
      }
      setLoading(false);
    }
  };

  useEffect(() => {
    let timer;
    if (paymentSuccess && orderId) {
      timer = setInterval(async () => {
        try {
          const res = await axios.get(`/api/payments/order-status/${orderId}`);
          setOrderStatus(res.data.status || 'pending');
        } catch {}
      }, 2000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [paymentSuccess, orderId]);

  const cardElementOptions = {
    style: {
      base: {
        fontSize: '16px',
        color: '#424770',
        '::placeholder': { color: '#aab7c4' },
        lineHeight: '1.5',
      },
    },
    hidePostalCode: true
  };

  return (
    <div className="checkout-container">
      <h2>Fictional Tech Shop</h2>
      {!paymentSuccess ? (
        <>
          <div className="product-selection">
            <h3>Browse Products</h3>
            <div className="product-grid">
              {products.map((product) => (
                <div key={product.id} className="product-card">
                  <h4>{product.name}</h4>
                  <p className="price">${(product.price / 100).toFixed(2)}</p>
                  <p className="description">{product.description}</p>
                  <button className="btn-primary" onClick={() => addToCart(product)}>Add to Cart</button>
                </div>
              ))}
            </div>
          </div>

          <div className="payment-form">
            <div className="cart">
              <h3>Your Cart</h3>
              {cart.length === 0 ? (
                <p>Cart is empty</p>
              ) : (
                <>
                  {cart.map((item) => (
                    <div className="cart-item" key={item.id}>
                      <div className="cart-info">
                        <span>{item.name}</span>
                        <span>${(item.price / 100).toFixed(2)}</span>
                      </div>
                      <div className="cart-actions">
                        <button className="btn-secondary" onClick={() => updateQuantity(item.id, -1)}>-</button>
                        <span>{item.quantity}</span>
                        <button className="btn-secondary" onClick={() => updateQuantity(item.id, 1)}>+</button>
                        <button className="btn-secondary" onClick={() => removeFromCart(item.id)}>Remove</button>
                      </div>
                    </div>
                  ))}
                  <div className="summary">
                    <div className="row">
                      <span>Subtotal</span>
                      <span>${(subtotal / 100).toFixed(2)}</span>
                    </div>
                    <div className="row">
                      <span>Shipping</span>
                      <span>
                        <select value={shipping} onChange={(e) => setShipping(e.target.value)}>
                          <option value="standard">Standard ${(500 / 100).toFixed(2)}</option>
                          <option value="express">Express ${(1500 / 100).toFixed(2)}</option>
                        </select>
                      </span>
                    </div>
                    <div className="row">
                      <span>Discount Code</span>
                      <span>
                        <input value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} placeholder="TECH10 / FUTURE20 / FREESHIP" />
                        <button className="btn-secondary" onClick={applyDiscount}>Apply</button>
                      </span>
                    </div>
                    <div className="row">
                      <span>Discount</span>
                      <span>-${(discountAmount / 100).toFixed(2)}</span>
                    </div>
                    <div className="row">
                      <span>Tax</span>
                      <span>${(tax / 100).toFixed(2)}</span>
                    </div>
                    <div className="row total">
                      <span>Total</span>
                      <span>${(total / 100).toFixed(2)}</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {!clientSecret ? (
              <button onClick={initializePayment} disabled={loading || cart.length === 0} className="btn-primary">
                {loading ? 'Initializing...' : cart.length === 0 ? 'Add items to cart' : `Pay $${(total / 100).toFixed(2)}`}
              </button>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="card-element-container">
                  <label>Card Details</label>
                  <CardElement options={cardElementOptions} />
                </div>
                <button type="submit" disabled={!stripe || loading} className="btn-primary">
                  {loading ? 'Processing...' : `Pay $${(total / 100).toFixed(2)}`}
                </button>
              </form>
            )}

            {error && <div className="error-message">{error}</div>}
          </div>
        </>
      ) : (
        <div className="success-message">
          <h3>Payment Successful</h3>
          <p>Order ID: {orderId}</p>
          <p>Status: <span className={`status-chip ${orderStatus}`}>{orderStatus}</span></p>
          <div className="receipt">
            {cart.map((item) => (
              <div className="row" key={item.id}>
                <span>{item.name} x{item.quantity}</span>
                <span>${((item.price * item.quantity) / 100).toFixed(2)}</span>
              </div>
            ))}
            <div className="row">
              <span>Shipping</span>
              <span>${(((appliedCode === 'FREESHIP' ? 0 : shippingCost)) / 100).toFixed(2)}</span>
            </div>
            <div className="row">
              <span>Tax</span>
              <span>${(tax / 100).toFixed(2)}</span>
            </div>
            <div className="row">
              <span>Discount</span>
              <span>-${(discountAmount / 100).toFixed(2)}</span>
            </div>
            <div className="row total">
              <span>Total Paid</span>
              <span>${(total / 100).toFixed(2)}</span>
            </div>
          </div>
          <button
            onClick={() => {
              setPaymentSuccess(false);
              setClientSecret('');
              setCart([]);
              setAppliedCode('');
              setDiscountCode('');
              setShipping('standard');
              setOrderStatus('pending');
            }}
            className="btn-secondary"
          >
            Make Another Payment
          </button>
        </div>
      )}
    </div>
  );
};

const Shop = () => {
  return (
    <Elements stripe={stripePromise}>
      <ShopForm />
    </Elements>
  );
};

export default Shop;
