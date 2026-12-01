/**
 * Testing helper: logs in with a FitLife account and saves a Firebase
 * ID token in .env as API_TOKEN, so requests.http can send it as
 * "Authorization: Bearer <token>". The token is valid for 1 hour.
 * The password is never saved, and .env is not committed to git.
 *
 * Usage: npm run token
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ENV_FILE = path.resolve(__dirname, '..', '.env');

/** Adds or replaces the API_TOKEN line in .env. */
function saveToken(token) {
  const current = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '';
  const lines = current.split(/\r?\n/).filter((line) => !line.startsWith('API_TOKEN='));
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  lines.push(`API_TOKEN=${token}`, '');
  fs.writeFileSync(ENV_FILE, lines.join('\n'));
}

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

/** Asks for the password without showing what is typed. */
function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl._writeToOutput = (text) => {
      if (!rl.muted) rl.output.write(text);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    rl.muted = true;
  });
}

async function main() {
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) {
    console.error('Add FIREBASE_WEB_API_KEY to your .env file first.');
    process.exitCode = 1;
    return;
  }

  const email = await ask('Email: ');
  const password = await askHidden('Password (hidden): ');

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const body = await response.json();

  if (!response.ok) {
    console.error('Login failed:', body.error?.message ?? response.status);
    process.exitCode = 1;
    return;
  }

  saveToken(body.idToken);
  console.log('\nLogged in. Token saved to .env as API_TOKEN (valid for 1 hour).');
}

// Setting exitCode (instead of calling process.exit) lets Node close the
// keyboard input cleanly on Windows before the script ends.
main().catch((error) => {
  console.error('Could not get a token:', error.message);
  process.exitCode = 1;
});
