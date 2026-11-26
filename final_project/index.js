const express = require('express');
const session = require('express-session');
const { randomBytes } = require('node:crypto');
const seedBooks = require('./router/booksdb.js');
const { createPublicRouter } = require('./router/general.js');
const { createCustomerRouter } = require('./router/auth_users.js');

function createApp() {
  const app = express();
  const books = structuredClone(seedBooks);
  const users = new Map();
  const jwtSecret = randomBytes(32).toString('hex');
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use('/customer', session({
    name: 'bookstore.sid', secret: randomBytes(32).toString('hex'),
    resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 1000 },
  }));
  app.use('/customer', createCustomerRouter({ books, users, jwtSecret }));
  app.use('/', createPublicRouter({ books, users }));
  app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body.' });
    return res.status(500).json({ message: 'Internal server error.' });
  });
  return app;
}
if (require.main === module) {
  const port = Number(process.env.PORT || 5000);
  createApp().listen(port, '0.0.0.0', () => console.log(`Bookstore server listening on port ${port}`));
}
module.exports = { createApp };
