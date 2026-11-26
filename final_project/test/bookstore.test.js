const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('../index.js');
const { getAllBooks, getBooksByISBN, getBooksByAuthor, getBooksByTitle } = require('../router/general.js');
let server, baseURL;
before(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseURL = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((resolve) => server.close(resolve)));
async function request(path, options = {}) {
  const response = await fetch(baseURL + path, {
    ...options, headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  return { status: response.status, body: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
}
async function registerAndLogin(username) {
  const body = JSON.stringify({ username, password: 'local-test-password' });
  assert.equal((await request('/register', { method: 'POST', body })).status, 201);
  const login = await request('/customer/login', { method: 'POST', body });
  assert.equal(login.status, 200);
  assert.ok(login.cookie);
  return login.cookie;
}
test('returns ten original books and empty initial reviews', async () => {
  const all = await request('/');
  assert.equal(all.status, 200);
  assert.equal(Object.keys(all.body).length, 10);
  assert.equal(all.body['1'].title, 'Things Fall Apart');
  assert.deepEqual((await request('/review/1')).body, {});
});
test('searches by ISBN, author and title, and handles missing books', async () => {
  assert.equal((await request('/isbn/8')).body.author, 'Jane Austen');
  assert.equal(Object.keys((await request('/author/Unknown')).body).length, 4);
  assert.equal((await request('/title/Things%20Fall%20Apart')).body['1'].author, 'Chinua Achebe');
  assert.deepEqual((await request('/author/Nobody')).body, {});
  assert.equal((await request('/isbn/missing')).status, 404);
  assert.equal((await request('/review/missing')).status, 404);
});
test('Axios promise, async/await and callback clients work concurrently', async () => {
  const [all, isbn, author, title, callbackBooks] = await Promise.all([
    getAllBooks(baseURL), getBooksByISBN(baseURL, 1), getBooksByAuthor(baseURL, 'Unknown'),
    getBooksByTitle(baseURL, 'Pride and Prejudice'),
    new Promise((resolve, reject) => getAllBooks(baseURL, (error, books) => error ? reject(error) : resolve(books))),
  ]);
  assert.equal(Object.keys(all).length, 10);
  assert.deepEqual(all, callbackBooks);
  assert.equal(isbn.author, 'Chinua Achebe');
  assert.equal(Object.keys(author).length, 4);
  assert.equal(title['8'].author, 'Jane Austen');
});
test('rejects invalid registration and wrong or unregistered login', async () => {
  assert.equal((await request('/register', { method: 'POST', body: '{}' })).status, 400);
  assert.equal((await request('/customer/login', { method: 'POST', body: JSON.stringify({ username: 'nobody', password: 'bad' }) })).status, 401);
  await registerAndLogin('validation-reader');
  assert.equal((await request('/customer/login', { method: 'POST', body: JSON.stringify({ username: 'validation-reader', password: 'wrong' }) })).status, 401);
});
test('concurrent duplicate registration has one winner', async () => {
  const attempt = () => request('/register', { method: 'POST', body: JSON.stringify({ username: 'duplicate-reader', password: 'sample' }) });
  const results = await Promise.all([attempt(), attempt()]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});
test('requires authentication to add or delete reviews', async () => {
  assert.equal((await request('/customer/auth/review/1', { method: 'PUT', body: JSON.stringify({ review: 'Unauthorized' }) })).status, 401);
  assert.equal((await request('/customer/auth/review/1', { method: 'DELETE' })).status, 401);
});
test('adds, updates and deletes only the signed-in user review', async () => {
  const alice = await registerAndLogin('reader-alice');
  const bob = await registerAndLogin('reader-bob');
  const add = (cookie, review) => request('/customer/auth/review/1', { method: 'PUT', headers: { Cookie: cookie }, body: JSON.stringify({ review }) });
  const additions = await Promise.all([add(alice, 'Alice first'), add(bob, 'Bob first')]);
  assert.ok(additions.every((r) => r.status === 201));
  const updated = await add(alice, 'Alice updated');
  assert.equal(updated.status, 200);
  assert.equal(updated.body.reviews['reader-bob'], 'Bob first');
  assert.equal(updated.body.reviews['reader-alice'], 'Alice updated');
  const deleted = await request('/customer/auth/review/1?username=reader-bob', { method: 'DELETE', headers: { Cookie: alice } });
  assert.equal(deleted.status, 200);
  assert.deepEqual(deleted.body.reviews, { 'reader-bob': 'Bob first' });
  assert.equal((await request('/customer/auth/review/1', { method: 'DELETE', headers: { Cookie: alice } })).status, 404);
});
test('rejects empty reviews, missing books and invalid session cookies', async () => {
  const cookie = await registerAndLogin('edge-reader');
  assert.equal((await request('/customer/auth/review/1', { method: 'PUT', headers: { Cookie: cookie }, body: JSON.stringify({ review: ' ' }) })).status, 400);
  assert.equal((await request('/customer/auth/review/missing', { method: 'DELETE', headers: { Cookie: cookie } })).status, 404);
  assert.equal((await request('/customer/auth/review/1', { method: 'DELETE', headers: { Cookie: 'bookstore.sid=invalid' } })).status, 401);
});
