require('dotenv').config();
const readline = require('readline');
const { env, validateEnv } = require('../src/config/env');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const { seedDefaultRoles } = require('../src/services/roleService');
const Role = require('../src/models/Role');
const User = require('../src/models/User');

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => { rl.close(); resolve(answer.trim()); });
  });
}

function askHidden(question) {
  if (!process.stdin.isTTY) return ask(question);
  return new Promise((resolve, reject) => {
    let value = '';
    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    const finish = () => { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener('data', onData); process.stdout.write('\n'); };
    const onData = (chunk) => {
      const key = chunk.toString();
      if (key === '\u0003') { finish(); reject(new Error('Administrator initialization cancelled.')); return; }
      if (key === '\r' || key === '\n') { finish(); resolve(value); return; }
      if (key === '\u007f' || key === '\b') { value = value.slice(0, -1); return; }
      if (/^[\x20-\x7E]+$/.test(key)) value += key;
    };
    process.stdin.on('data', onData);
  });
}

(async () => {
  try {
    validateEnv(); await connectDatabase(env.mongoUri); await seedDefaultRoles();
    const email = (process.env.ADMIN_EMAIL || await ask('Administrator email: ')).toLowerCase();
    const name = process.env.ADMIN_NAME || await ask('Administrator name: ');
    const password = process.env.ADMIN_PASSWORD || await askHidden('Administrator password (12+ mixed characters): ');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a valid administrator email.');
    if (password.length < 12 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) throw new Error('Password must be 12+ characters and include uppercase, lowercase, a number, and a symbol.');
    if (await User.exists({ email })) throw new Error('An account with that email already exists. No changes were made.');
    const role = await Role.findOne({ key: 'owner' });
    const user = new User({ name, email, role: role._id }); await user.setPassword(password); await user.save();
    delete process.env.ADMIN_PASSWORD;
    console.log(`Administrator created for ${email}.`);
  } catch (error) { console.error(`Administrator initialization failed: ${error.message}`); process.exitCode = 1; }
  finally { await disconnectDatabase(); }
})();
