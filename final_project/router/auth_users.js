const express = require('express');
const jwt = require('jsonwebtoken');
const { scrypt, timingSafeEqual } = require('node:crypto');
const deriveKey = require('node:util').promisify(scrypt);

function createCustomerRouter({ books, users, jwtSecret }) {
  const router = express.Router();
  router.post('/login', async (req, res, next) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > 128) {
      return res.status(400).json({ message: 'Provide username and password.' });
    }
    const user = users.get(username);
    if (!user) return res.status(401).json({ message: 'Invalid username or password.' });
    try {
      const actual = await deriveKey(password, user.salt, 64);
      if (!timingSafeEqual(actual, Buffer.from(user.hash, 'hex'))) {
        return res.status(401).json({ message: 'Invalid username or password.' });
      }
      req.session.regenerate((error) => {
        if (error) return next(error);
        req.session.authorization = jwt.sign({ username }, jwtSecret, { algorithm: 'HS256', expiresIn: '1h' });
        return res.json({ message: 'User successfully logged in.', username });
      });
    } catch (error) { next(error); }
  });
  router.use('/auth', (req, res, next) => {
    try {
      const token = req.session?.authorization;
      if (!token) return res.status(401).json({ message: 'Please log in to manage your reviews.' });
      const claims = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
      if (!users.has(claims.username)) throw new Error('Unknown account');
      req.username = claims.username;
      return next();
    } catch {
      return res.status(401).json({ message: 'Session is invalid or expired. Please log in again.' });
    }
  });
  router.put('/auth/review/:isbn', (req, res) => {
    if (!Object.hasOwn(books, req.params.isbn)) return res.status(404).json({ message: 'Book not found.' });
    const book = books[req.params.isbn];
    const review = req.body?.review ?? req.query.review;
    if (typeof review !== 'string' || !review.trim() || review.length > 2000) {
      return res.status(400).json({ message: 'Provide a review between 1 and 2000 characters.' });
    }
    const existed = Object.hasOwn(book.reviews, req.username);
    // Keep identity tied to the verified session and avoid prototype-key assignment.
    Object.defineProperty(book.reviews, req.username, {
      value: review.trim(), writable: true, configurable: true, enumerable: true,
    });
    return res.status(existed ? 200 : 201).json({
      message: existed ? 'Review successfully updated.' : 'Review successfully added.',
      isbn: req.params.isbn, reviews: book.reviews,
    });
  });
  router.delete('/auth/review/:isbn', (req, res) => {
    if (!Object.hasOwn(books, req.params.isbn)) return res.status(404).json({ message: 'Book not found.' });
    const book = books[req.params.isbn];
    if (!Object.hasOwn(book.reviews, req.username)) return res.status(404).json({ message: 'You have no review for this book.' });
    delete book.reviews[req.username];
    return res.json({ message: 'Review successfully deleted.', isbn: req.params.isbn, reviews: book.reviews });
  });
  return router;
}
module.exports = { createCustomerRouter };
