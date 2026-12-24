import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with ${signal ?? code}`));
    });
  });
}

try {
  await run('docker', [
    'compose', 'up', '-d', '--wait',
    'postgres', 'redis', 'mailpit', 'docling', 'rustfs',
  ]);
  await run(npm, ['run', 'db:migrate']);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const children = [
  spawn(npm, ['run', 'dev:api'], { stdio: 'inherit', detached: !isWindows }),
  spawn(npm, ['run', 'dev:web'], { stdio: 'inherit', detached: !isWindows }),
];
let stopping = false;

function stop(signal, exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (child.exitCode !== null || child.killed) continue;
    try {
      if (!isWindows && child.pid) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch {
      child.kill(signal);
    }
  }
}

process.once('SIGINT', () => stop('SIGINT'));
process.once('SIGTERM', () => stop('SIGTERM'));

for (const child of children) {
  child.once('error', (error) => {
    console.error(error);
    stop('SIGTERM', 1);
  });
  child.once('exit', (code, signal) => {
    if (!stopping) stop('SIGTERM', code && code !== 0 ? code : signal ? 1 : 0);
  });
}
