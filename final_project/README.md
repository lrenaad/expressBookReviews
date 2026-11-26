# Online Bookstore Review API

Express application based on the official IBM `expressBookReviews` starter.
It preserves the original ten entries in `router/booksdb.js` and implements public
book search, user registration, session login, and review ownership.

## Run

Use Node.js 22+ (the local environment uses Node.js 24.17.0):

```bash
cd final_project
npm ci
npm start
```

The default port is 5000 and the server binds to `0.0.0.0` for lab preview.
In IBM Skills Network Labs, select port 5000 in Launch Application / preview.
The actual hosted lab runtime has not been verified.
Use `npm.cmd` on Windows if PowerShell blocks `npm.ps1`.

## API

| Method | Route | Result |
| --- | --- | --- |
| GET | `/` | All ten original books |
| GET | `/isbn/:isbn` | One book, or 404 |
| GET | `/author/:author` | Matching books keyed by ISBN |
| GET | `/title/:title` | Matching books keyed by ISBN |
| GET | `/review/:isbn` | Reviews for a book |
| POST | `/register` | Register with JSON username and password |
| POST | `/customer/login` | Log in and set the session cookie |
| PUT | `/customer/auth/review/:isbn` | Add or replace the signed-in user's review |
| DELETE | `/customer/auth/review/:isbn` | Delete only the signed-in user's review |

Searches by author and title compare full values without case sensitivity. URL-encode
spaces and other reserved characters. Usernames are unique. Reviews accept JSON
`{"review":"text"}` or the lab's `?review=text` query parameter.

`router/general.js` also includes working Axios HTTP clients: a callback/promise
implementation for all books, a promise for ISBN, and async/await author and title
clients. Tests exercise these clients against the real local API concurrently.

## Test and collect real evidence

```bash
npm test
npm run evidence
```

The evidence command starts an isolated local application on port 5000 and runs
real curl processes in the required order. Stop any existing server on that port
first. It saves commands and their actual responses in the certificate workspace's
`output/bookstore` directory. `registration.json`, `review.json`, and
`updated-review.json` are the input files referenced by those commands.
Run the recorded commands from that evidence directory with a fresh server for
reproduction. The generated local demonstration account is disposable. Cookie
evidence is deleted after collection, and no real account credentials are used.

Users, reviews and sessions are in memory and reset on restart. Passwords use
salted scrypt hashes. Session and JWT secrets are generated on startup. This is a
course application, not a persistent production identity service.

## Source-name discrepancy

The inspected assessment names `ibm-developer-skills-network/expressBookReview`
(singular). Its public API returned 404. The official source located and cloned is
`ibm-developer-skills-network/expressBookReviews` (plural). Do not invent a fork
relationship with the unavailable singular repository. The actual fork evidence
must reflect GitHub's real parent metadata.

The repository is now published with the owner's approval at
https://github.com/lrenaad/expressBookReviews. Its actual parent metadata and the
public general.js URL were verified. No assessment submission or grade is implied
by this publication. Review the implementation and applicable course rules before
using it for an assessment.
