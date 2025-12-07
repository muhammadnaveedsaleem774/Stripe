import React, { useState, useEffect } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  CardElement,
  useStripe,
  useElements
} from '@stripe/react-stripe-js';
import axios from 'axios';
import './Checkout.css';

// Replace with your Stripe publishable test key
const stripePromise = loadStripe('pk_test_51SIBjmINYwgOHY8i38T9uoqEw0IRrdGjkH7Uo02UVS7qH4WhjaKhBHr03wNcRbDTxsOFfB1ysZPVBI9tKyNyhd4Z00mXbK2f9b');

const CheckoutForm = () => {
  const stripe = useStripe();
  const elements = useElements();
  const [clientSecret, setClientSecret] = useState('');
  const [orderId, setOrderId] = useState('');
  const [loading, setLoading] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [error, setError] = useState('');

  const products = [
    { id: 1, name: 'Basic Plan', price: 1999, description: 'Perfect for starters' },
    { id: 2, name: 'Pro Plan', price: 4999, description: 'For growing businesses' },
    { id: 3, name: 'Enterprise Plan', price: 9999, description: 'Advanced features' }
  ];

  const [selectedProduct, setSelectedProduct] = useState(products[0]);

  const handleProductSelect = (product) => {
    setSelectedProduct(product);
    setClientSecret(''); // Reset client secret when product changes
  };

  const initializePayment = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await axios.post('/api/payments/create-payment-intent', {
        amount: selectedProduct.price,
        currency: 'usd',
        customerEmail: 'customer@example.com',
        description: selectedProduct.name
      });

      setClientSecret(response.data.clientSecret);
      setOrderId(response.data.orderId);
    } catch (err) {
      setError('Failed to initialize payment. Please try again.');
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    if (!stripe || !elements) {
      return;
    }

    const cardElement = elements.getElement(CardElement);

    const { error: stripeError, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
      payment_method: {
        card: cardElement,
        billing_details: {
          email: 'customer@example.com',
        },
      }
    });

    if (stripeError) {
      setError(stripeError.message);
      setLoading(false);
    } else {
      if (paymentIntent.status === 'succeeded') {
        // Confirm payment with backend
        await axios.post('/api/payments/confirm-payment', {
          paymentIntentId: paymentIntent.id,
          orderId: orderId
        });
        
        setPaymentSuccess(true);
      }
      setLoading(false);
    }
  };

  const cardElementOptions = {
    style: {
      base: {
        fontSize: '16px',
        color: '#424770',
        '::placeholder': {
          color: '#aab7c4',
        },
        padding: '10px 12px',
      },
    },
    hidePostalCode: true
  };

  return (
    <div className="checkout-container">
      <h2>Complete Your Purchase</h2>
      
      {!paymentSuccess ? (
        <>
          {/* Product Selection */}
          <div className="product-selection">
            <h3>Select a Plan</h3>
            <div className="product-grid">
              {products.map(product => (
                <div 
                  key={product.id}
                  className={`product-card ${selectedProduct.id === product.id ? 'selected' : ''}`}
                  onClick={() => handleProductSelect(product)}
                >
                  <h4>{product.name}</h4>
                  <p className="price">${(product.price / 100).toFixed(2)}</p>
                  <p className="description">{product.description}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Payment Form */}
          <div className="payment-form">
            {!clientSecret ? (
              <button 
                onClick={initializePayment}
                disabled={loading}
                className="btn-primary"
              >
                {loading ? 'Initializing...' : `Pay $${(selectedProduct.price / 100).toFixed(2)}`}
              </button>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="card-element-container">
                  <label>Card Details</label>
                  <CardElement options={cardElementOptions} />
                </div>
                
                <button 
                  type="submit" 
                  disabled={!stripe || loading}
                  className="btn-primary"
                >
                  {loading ? 'Processing...' : `Pay $${(selectedProduct.price / 100).toFixed(2)}`}
                </button>
              </form>
            )}

            {error && <div className="error-message">{error}</div>}
          </div>
        </>
      ) : (
        <div className="success-message">
          <h3>🎉 Payment Successful!</h3>
          <p>Thank you for your purchase of {selectedProduct.name}.</p>
          <p>Order ID: {orderId}</p>
          <button 
            onClick={() => {
              setPaymentSuccess(false);
              setClientSecret('');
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

const Checkout = () => {
  return (
    <Elements stripe={stripePromise}>
      <CheckoutForm />
    </Elements>
  );
};

export default Checkout;