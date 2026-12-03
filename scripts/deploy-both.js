const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const thisRepo = path.resolve(__dirname, '..');
const parent = path.dirname(thisRepo);
const frontendDir = path.join(parent, 'sinergy-erp-frontend-clients');
const backendDir = path.join(parent, 'sinergy-erp-backend-clients');

function run(command, cwd) {
  console.log(`\n[${path.basename(cwd)}] ${command}`);
  execSync(command, { stdio: 'inherit', cwd, shell: true, env: process.env });
}

function getSshKeyPath() {
  return path.resolve(thisRepo, '..', '..', '..', 'ssh', 'sinergy');
}

function ensureGitSshAuth() {
  const keyPath = getSshKeyPath();
  if (!fs.existsSync(keyPath)) {
    console.warn(`SSH key not found at ${keyPath}; git push may fail.`);
    return;
  }

  const keyForSsh = keyPath.replace(/\\/g, '/');
  process.env.GIT_SSH_COMMAND = `ssh -i "${keyForSsh}" -o IdentitiesOnly=yes`;

  try {
    if (process.platform === 'win32') {
      execSync(
        'powershell -NoProfile -Command "Start-Service ssh-agent -ErrorAction SilentlyContinue"',
        { stdio: 'inherit', shell: true }
      );
    }
    execSync(`ssh-add "${keyPath}"`, { stdio: 'inherit', shell: true });
  } catch {
    // GIT_SSH_COMMAND alcanza para git push.
  }
}

if (!fs.existsSync(frontendDir) || !fs.existsSync(backendDir)) {
  console.error('Se esperan estas carpetas hermanas:');
  console.error(`  ${frontendDir}`);
  console.error(`  ${backendDir}`);
  process.exit(1);
}

ensureGitSshAuth();

process.env.CHANGELOG_HOLD = '1';

const changelogLib = path.join(backendDir, 'scripts', 'lib', 'session-changelog.js');
if (fs.existsSync(changelogLib)) {
  const pendingNotes = require(changelogLib).pendingEntries(backendDir);
  if (pendingNotes.length) {
    console.log(`Changelog pendiente: ${pendingNotes.length} solicitud(es) para el commit.`);
  }
}

// --publish: al terminar, pide a Synergy ERP Admin (abierto en esta computadora) que
// publique con sus llaves. Solo se usa cuando el usuario lo confirma.
const shouldPublish = process.argv.includes('--publish');

console.log('=== Frontend: build + commit + push ===');
run('npm run build:deploy', frontendDir);

console.log('=== Backend: build + commit dist + push ===');
run('npm run build:deploy', backendDir);

console.log('\nDeploy front + back listo.');

if (shouldPublish) {
  publishWithAdmin().catch((error) => {
    console.error(`\nNo se pudo publicar con el Admin: ${error.message}`);
    process.exitCode = 2;
  });
}

/** Archivo que deja el Admin al abrirse: puerto y token de su servidor local. */
function adminSessionFile() {
  const base = process.env.APPDATA || path.join(require('os').homedir(), '.config');
  return path.join(base, 'Synergy ERP Admin', 'runtime.json');
}

async function publishWithAdmin() {
  console.log('\n=== Publicar con Synergy ERP Admin ===');
  const file = adminSessionFile();
  if (!fs.existsSync(file)) {
    throw new Error('Synergy ERP Admin no está abierto (o es una versión sin publicar desde el deploy). Ábrelo y publica desde ahí.');
  }
  const session = JSON.parse(fs.readFileSync(file, 'utf8'));
  const base = `http://127.0.0.1:${session.port}`;
  const headers = { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' };

  let target;
  try {
    const res = await fetch(`${base}/api/publish/target`, { headers, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`respondió ${res.status}`);
    target = await res.json();
  } catch (error) {
    throw new Error(`el Admin no responde (${error.message}). Ábrelo de nuevo y publica desde ahí.`);
  }
  if (!target.ready) throw new Error(target.reason || 'falta configurar la publicación en el Admin.');

  console.log(`Publicando en ${target.instanceId} (${target.directory || '~'} · ${target.command} · opción ${target.choice})…`);
  const res = await fetch(`${base}/api/publish/default`, {
    method: 'POST',
    headers,
    body: '{}',
    signal: AbortSignal.timeout(25 * 60_000),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(result.message || `el Admin respondió ${res.status}`);

  const tail = String(result.output || '').split(/\r?\n/).slice(-25).join('\n');
  if (tail) console.log(tail);
  if (!result.ok) throw new Error('la publicación terminó con error (revisa la salida de arriba o el Admin).');
  console.log('\nPublicado con Synergy ERP Admin.');
}
