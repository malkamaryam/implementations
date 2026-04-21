require('dotenv').config();
const express = require('express');
const axios = require('axios');
const crypto = require('crypto');

const app = express();

// Parse JSON bodies but keep raw body for webhook verification
app.use((req, res, next) => {
  let data = '';
  req.on('data', chunk => data += chunk);
  req.on('end', () => {
    req.rawBody = data;
    try { req.body = JSON.parse(data); } catch { req.body = {}; }
    next();
  });
});

// Serve a basic HTML page
app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;max-width:500px;margin:80px auto;text-align:center">
        <h1>My Store</h1>
        <p>Click below to buy the product.</p>
        <a href="/create-checkout">
          <button style="padding:12px 24px;font-size:16px;cursor:pointer">Buy Now</button>
        </a>
        <p id="msg" style="color:green"></p>
      </body>
    </html>
  `);
});

// Route: create a Lemon Squeezy checkout and redirect user
app.get('/create-checkout', async (req, res) => {
  try {
    const response = await axios.post(
      'https://api.lemonsqueezy.com/v1/checkouts',
      {
        data: {
          type: 'checkouts',
          attributes: {
            checkout_options: {
              embed: false,
            },
            product_options: {
              redirect_url: `http://localhost:${process.env.PORT}/success`,
            },
          },
          relationships: {
            store: {
              data: { type: 'stores', id: process.env.LEMON_STORE_ID },
            },
            variant: {
              data: { type: 'variants', id: process.env.LEMON_VARIANT_ID },
            },
          },
        },
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.LEMON_API_KEY}`,
          Accept: 'application/vnd.api+json',
          'Content-Type': 'application/vnd.api+json',
        },
      }
    );

    const checkoutUrl = response.data.data.attributes.url;
    res.redirect(checkoutUrl);
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).send('Failed to create checkout');
  }
});

// Route: success page after payment
app.get('/success', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;max-width:500px;margin:80px auto;text-align:center">
        <h1>Payment successful!</h1>
        <p>Thanks for your purchase.</p>
        <a href="/">Back to store</a>
      </body>
    </html>
  `);
});

// Route: Lemon Squeezy webhook
app.post('/webhook', (req, res) => {
  const secret = process.env.LEMON_WEBHOOK_SECRET;
  const signature = req.headers['x-signature'];

  // Verify the webhook signature
  const hmac = crypto.createHmac('sha256', secret);
  const digest = hmac.update(req.rawBody).digest('hex');

  if (digest !== signature) {
    console.log('Invalid webhook signature');
    return res.status(401).send('Invalid signature');
  }

  const event = req.headers['x-event-name'];
  const payload = req.body;

  console.log(`Received event: ${event}`);

  if (event === 'order_created') {
    const order = payload.data.attributes;
    console.log(`New order from: ${order.user_email}`);
    console.log(`Total: ${order.total_formatted}`);
    // Add your fulfillment logic here (e.g. send email, unlock access)
  }

  if (event === 'subscription_created') {
    const sub = payload.data.attributes;
    console.log(`New subscription: ${sub.user_email}`);
    // Handle subscription activation
  }

  res.status(200).send('OK');
});

app.listen(process.env.PORT, () => {
  console.log(`Server running at http://localhost:${process.env.PORT}`);
});