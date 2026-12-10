import '../src/config/env.js';
import bcrypt from 'bcryptjs';

if (process.env.DEMO_MODE !== 'false' || !process.env.DATABASE_URL) {
  throw new Error('Set DEMO_MODE=false and configure DATABASE_URL before bootstrapping a database administrator.');
}

const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 16) {
  throw new Error('Set BOOTSTRAP_ADMIN_NAME, a valid BOOTSTRAP_ADMIN_EMAIL, and a BOOTSTRAP_ADMIN_PASSWORD of at least 16 characters.');
}

const { create, disconnectStore, findByUnique, initializeStore } = await import('../src/services/store.js');

try {
  await initializeStore();
  if (await findByUnique('users', 'email', email)) {
    throw new Error('An account already exists for the configured bootstrap email.');
  }
  const user = await create('users', {
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: 'ADMIN',
  });
  console.log(`Created administrator account ${user.email}. Remove the BOOTSTRAP_ADMIN_* values from your environment.`);
} finally {
  await disconnectStore();
}
