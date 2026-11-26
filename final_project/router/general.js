const express = require('express');
const axios = require('axios');
const { scrypt, randomBytes } = require('node:crypto');
const deriveKey = require('node:util').promisify(scrypt);

// Real HTTP client implementations for the four retrieval tasks.
function getAllBooks(baseURL, callback) {
  const request = axios.get('/', { baseURL, timeout: 5000, proxy: false }).then((r) => r.data);
  if (callback) request.then((books) => callback(null, books), (error) => callback(error));
  return request;
}
function getBooksByISBN(baseURL, isbn) {
  return axios.get(`/isbn/${encodeURIComponent(isbn)}`, { baseURL, timeout: 5000, proxy: false }).then((r) => r.data);
}
async function getBooksByAuthor(baseURL, author) {
  const response = await axios.get(`/author/${encodeURIComponent(author)}`, { baseURL, timeout: 5000, proxy: false });
  return response.data;
}
async function getBooksByTitle(baseURL, title) {
  const response = await axios.get(`/title/${encodeURIComponent(title)}`, { baseURL, timeout: 5000, proxy: false });
  return response.data;
}

function createPublicRouter({ books, users }) {
  const router = express.Router();
  router.post('/register', async (req, res, next) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(username) ||
        typeof password !== 'string' || !password.trim() || password.length > 128) {
      return res.status(400).json({ message: 'Provide a valid username and a nonempty password.' });
    }
    if (users.has(username)) return res.status(409).json({ message: 'Username already exists.' });
    try {
      const salt = randomBytes(16).toString('hex');
      const hash = await deriveKey(password, salt, 64);
      // Recheck after awaiting hashing to handle concurrent registrations.
      if (users.has(username)) return res.status(409).json({ message: 'Username already exists.' });
      users.set(username, { salt, hash: hash.toString('hex') });
      return res.status(201).json({ message: 'User successfully registered. You can now log in.', username });
    } catch (error) { next(error); }
  });
  router.get('/', (req, res) => res.json(books));
  router.get('/isbn/:isbn', (req, res) => {
    if (!Object.hasOwn(books, req.params.isbn)) return res.status(404).json({ message: 'Book not found.' });
    return res.json(books[req.params.isbn]);
  });
  router.get('/author/:author', (req, res) => {
    const matches = Object.fromEntries(Object.entries(books).filter(([, book]) =>
      book.author.toLowerCase() === req.params.author.toLowerCase()));
    return res.json(matches);
  });
  router.get('/title/:title', (req, res) => {
    const matches = Object.fromEntries(Object.entries(books).filter(([, book]) =>
      book.title.toLowerCase() === req.params.title.toLowerCase()));
    return res.json(matches);
  });
  router.get('/review/:isbn', (req, res) => {
    if (!Object.hasOwn(books, req.params.isbn)) return res.status(404).json({ message: 'Book not found.' });
    return res.json(books[req.params.isbn].reviews);
  });
  return router;
}
module.exports = { createPublicRouter, getAllBooks, getBooksByISBN, getBooksByAuthor, getBooksByTitle };
