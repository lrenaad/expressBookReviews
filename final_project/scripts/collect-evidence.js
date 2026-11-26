const { createApp } = require('../index.js');
const { once } = require('node:events');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs/promises');
const path = require('node:path');
const run = promisify(execFile);

async function main() {
  const directory = path.resolve(__dirname, '../../../../../output/bookstore');
  await fs.mkdir(directory, { recursive: true });
  const curl = process.platform === 'win32' ? 'curl.exe' : 'curl';
  const server = createApp().listen(5000, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:5000';
  const report = [];
  const quote = (value) => /[\s"']/.test(value) ? `'${value.replaceAll("'", "''")}'` : value;

  async function capture(name, args, expectedStatus) {
    const fullArgs = ['--silent', '--show-error', '--max-time', '15', ...args, '--write-out', '\nHTTP_STATUS:%{http_code}\n'];
    const { stdout, stderr } = await run(curl, fullArgs, { cwd: directory, encoding: 'utf8' });
    const status = Number(stdout.match(/HTTP_STATUS:(\d+)/)?.[1]);
    if (status !== expectedStatus) throw new Error(`${name}: expected ${expectedStatus}, received ${status}: ${stdout}`);
    if (stderr) throw new Error(`${name}: ${stderr}`);
    const command = [curl, ...fullArgs.map(quote)].join(' ');
    await fs.writeFile(path.join(directory, name), `${command}\n${stdout}`, 'utf8');
    report.push({ file: name, status, command });
    console.log(`${name}: actual HTTP ${status} output saved`);
  }

  try {
    // This is a disposable local demonstration account, not a GitHub credential.
    await fs.writeFile(path.join(directory, 'registration.json'), JSON.stringify({ username: 'lab-reader', password: 'LocalDemoOnly-2026' }));
    await fs.writeFile(path.join(directory, 'review.json'), JSON.stringify({ review: 'A thoughtful story with memorable characters.' }));
    await fs.writeFile(path.join(directory, 'updated-review.json'), JSON.stringify({ review: 'Updated review: a memorable story worth revisiting.' }));
    await capture('getallbooks', [base + '/'], 200);
    await capture('getbooksbyISBN', [base + '/isbn/1'], 200);
    await capture('getbooksbyauthor', [base + '/author/Unknown'], 200);
    await capture('getbooksbytitle', [base + '/title/Things%20Fall%20Apart'], 200);
    await capture('getbookreview', [base + '/review/1'], 200);
    await capture('register', ['--json', '@registration.json', base + '/register'], 201);
    await capture('login', ['--cookie-jar', '.cookies.txt', '--json', '@registration.json', base + '/customer/login'], 200);
    await capture('reviewadded', ['--cookie', '.cookies.txt', '-X', 'PUT', '--json', '@review.json', base + '/customer/auth/review/1'], 201);
    await capture('reviewmodified', ['--cookie', '.cookies.txt', '-X', 'PUT', '--json', '@updated-review.json', base + '/customer/auth/review/1'], 200);
    await capture('deletereview', ['--cookie', '.cookies.txt', '-X', 'DELETE', base + '/customer/auth/review/1'], 200);
    await fs.writeFile(path.join(directory, 'execution-report.json'), JSON.stringify({
      node: process.version, checked_at: new Date().toISOString(), source: 'Real local HTTP server and curl child processes',
      registration_payload_file: 'registration.json', cookie_file_removed_after_run: true, results: report,
    }, null, 2));
  } finally {
    await fs.rm(path.join(directory, '.cookies.txt'), { force: true });
    await new Promise((resolve) => server.close(resolve));
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
