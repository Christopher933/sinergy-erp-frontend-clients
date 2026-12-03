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

/**
 * Publica en el servidor con Synergy ERP Admin (botón "Publicar" de la instancia
 * predeterminada), solo si la app está abierta. Lee el puerto y la sesión del archivo
 * local que deja el Admin al arrancar. Si algo falla, solo avisa: el deploy ya quedó.
 */
async function publishWithAdmin() {
  const os = require('os');
  const runtimeFile = path.join(os.homedir(), '.synergy-erp-admin', 'runtime.json');
  if (!fs.existsSync(runtimeFile)) {
    console.log('\nSynergy ERP Admin no está abierto: publica desde ahí cuando quieras.');
    return;
  }
  let runtime;
  try {
    runtime = JSON.parse(fs.readFileSync(runtimeFile, 'utf8'));
    process.kill(runtime.pid, 0); // ¿sigue vivo el proceso?
  } catch {
    console.log('\nSynergy ERP Admin no está abierto: publica desde ahí cuando quieras.');
    return;
  }
  const base = `http://127.0.0.1:${runtime.port}`;
  const headers = { Authorization: `Bearer ${runtime.token}`, 'Content-Type': 'application/json' };
  try {
    const state = await (await fetch(`${base}/api/publish`, { headers })).json();
    const instanceId = state?.settings?.defaultInstanceId;
    if (!instanceId) {
      console.log('\nSynergy ERP Admin no tiene instancia predeterminada: elige una y publica desde ahí.');
      return;
    }
    console.log(`\n=== Publicando en el servidor (${instanceId}) con Synergy ERP Admin ===`);
    const response = await fetch(`${base}/api/publish/instances/${encodeURIComponent(instanceId)}/deploy`, {
      method: 'POST',
      headers,
      body: '{}',
      signal: AbortSignal.timeout(21 * 60_000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.warn(`No se pudo publicar: ${result?.message || response.status}. Publica desde Synergy ERP Admin.`);
      return;
    }
    const tail = String(result.output || '').split('\n').slice(-15).join('\n');
    if (tail) console.log(tail);
    console.log(result.ok ? 'Publicación en el servidor terminada.' : 'La publicación terminó con error; revisa Synergy ERP Admin.');
  } catch (error) {
    console.warn(`No se pudo publicar con Synergy ERP Admin: ${error.message}. El deploy sí quedó.`);
  }
}

console.log('=== Frontend: build + commit + push ===');
run('npm run build:deploy', frontendDir);

console.log('=== Backend: build + commit dist + push ===');
run('npm run build:deploy', backendDir);

console.log('\nDeploy front + back listo.');

publishWithAdmin();
