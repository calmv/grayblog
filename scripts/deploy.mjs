#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const args = new Set(process.argv.slice(2));
const skipBuild = args.has('--skip-build');
const skipCheck = args.has('--skip-check');
const dryRun = args.has('--dry-run');
const showHelp = args.has('--help') || args.has('-h');

if (showHelp) {
  console.log(`用法: npm run deploy [-- 选项]

本地构建并通过 SSH 直接同步 dist/ 到 VPS（全量镜像，自动清理已删除页面）。

选项:
  --dry-run      仅校验配置、构建并统计产物，不连接 VPS
  --skip-check   跳过 astro check，仅构建并推送
  --skip-build   跳过检查与构建，直接推送现有 dist/
  -h, --help     显示帮助

配置文件:
  复制 deploy/deploy.env.example 为 deploy/deploy.env 并填写 VPS 信息。`);
  process.exit(0);
}

const envPath = resolve('deploy/deploy.env');

function parseEnvFile(filePath) {
  const result = {};
  const text = readFileSync(filePath, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

const fileEnv = existsSync(envPath) ? parseEnvFile(envPath) : {};
const getVar = (name, fallback = '') =>
  (process.env[name] ?? fileEnv[name] ?? fallback).trim();

const host = getVar('VPS_HOST');
const user = getVar('VPS_USER');
const port = getVar('VPS_PORT', '22');
const rawPath = getVar('VPS_PATH');
const rawKey = getVar('SSH_KEY');

if (!host || !user || !rawPath) {
  console.error('缺少 VPS 部署配置。请先完成以下步骤：');
  console.error('  1. 复制 deploy/deploy.env.example 为 deploy/deploy.env');
  console.error('  2. 填写 VPS_HOST、VPS_USER、VPS_PATH（可选 VPS_PORT / SSH_KEY）');
  console.error('  3. 重新运行 npm run deploy');
  process.exit(1);
}

if (host === '1.2.3.4' && !dryRun) {
  console.error('请先在 deploy/deploy.env 中把示例 VPS_HOST=1.2.3.4 替换为你的真实 VPS IP 或域名。');
  process.exit(1);
}

if (!/^[A-Za-z0-9._-]+$/.test(host)) {
  console.error(`VPS_HOST 格式非法: ${host}`);
  process.exit(1);
}

if (!/^[A-Za-z0-9._-]+$/.test(user)) {
  console.error(`VPS_USER 格式非法: ${user}`);
  process.exit(1);
}

if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  console.error(`VPS_PORT 必须为 1–65535 的整数: ${port}`);
  process.exit(1);
}

const targetPath = rawPath.replace(/\/+$/, '');
if (
  !targetPath.startsWith('/') ||
  targetPath === '/' ||
  targetPath.includes('..') ||
  !/^\/[A-Za-z0-9._/-]+$/.test(targetPath)
) {
  console.error(`VPS_PATH 必须为安全的绝对目录路径（例如 /var/www/blog），当前值: ${rawPath}`);
  process.exit(1);
}

let keyPath = '';
if (rawKey) {
  keyPath = rawKey.startsWith('~') ? join(homedir(), rawKey.slice(1)) : resolve(rawKey);
  if (!existsSync(keyPath)) {
    console.error(`找不到指定的 SSH 私钥文件: ${keyPath}`);
    process.exit(1);
  }
}

function runNpmScript(scriptName) {
  const res = spawnSync(`npm run ${scriptName}`, {
    stdio: 'inherit',
    shell: true,
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

if (!skipBuild) {
  if (!skipCheck) {
    console.log('\n[1/3] 运行静态类型检查 (npm run check)...');
    runNpmScript('check');
  }
  console.log('\n[2/3] 构建生产静态产物与全文索引 (npm run build)...');
  runNpmScript('build');
}

const distDir = resolve('dist');
if (!existsSync(join(distDir, 'index.html'))) {
  console.error('未找到 dist/index.html，请先运行 npm run build 或移除 --skip-build 参数。');
  process.exit(1);
}

function measureDir(dir) {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = measureDir(full);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(full).size;
    }
  }
  return { files, bytes };
}

const stats = measureDir(distDir);
const sizeMB = (stats.bytes / (1024 * 1024)).toFixed(2);
console.log(`\n产物统计: dist/ 共 ${stats.files} 个文件（${sizeMB} MB）`);
console.log(`目标 VPS: ${user}@${host}:${targetPath} (SSH 端口 ${port}${keyPath ? `，私钥 ${keyPath}` : ''})`);

if (dryRun) {
  console.log('\n[dry-run] 检查通过，未连接 VPS。确认无误后执行 npm run deploy 正式推送。');
  process.exit(0);
}

console.log('\n[3/3] 通过 SSH 流式上传并原子覆盖到 VPS...');

// 先完整解压到 VPS 临时目录并统一权限（避免中途断网破坏线上站点或导致 Caddy 403），
// 再使用 rsync --delete（或纯 POSIX 回退）同步到目标目录，自动清除已删除文章的旧文件。
const remoteScript = [
  'set -eu',
  `TARGET='${targetPath}'`,
  'STAGE=$(mktemp -d /tmp/grayblog-release.XXXXXX)',
  'trap \'rm -rf "$STAGE"\' EXIT',
  'tar --no-same-owner -xzf - -C "$STAGE"',
  'chmod 755 "$STAGE"',
  'chmod -R a+rX "$STAGE"',
  'mkdir -p "$TARGET"',
  'chmod 755 "$TARGET"',
  'if command -v rsync >/dev/null 2>&1; then rsync -a --delete "$STAGE"/ "$TARGET"/; else find "$TARGET" -mindepth 1 -maxdepth 1 -exec rm -rf {} +; cp -a "$STAGE"/. "$TARGET"/; fi',
].join('; ');

const sshArgs = ['-p', port];
if (keyPath) sshArgs.push('-i', keyPath);
sshArgs.push(`${user}@${host}`, remoteScript);

const tarProc = spawn('tar', ['-czf', '-', '-C', distDir, '.'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});

const sshProc = spawn('ssh', sshArgs, {
  stdio: ['pipe', 'inherit', 'inherit'],
});

sshProc.stdin.on('error', () => {});
tarProc.stdout.pipe(sshProc.stdin);

let tarCode = 0;
let sshCode = 0;

const done = Promise.all([
  new Promise((resolvePromise, rejectPromise) => {
    tarProc.on('error', rejectPromise);
    tarProc.on('close', (code) => {
      tarCode = code ?? 1;
      resolvePromise();
    });
  }),
  new Promise((resolvePromise, rejectPromise) => {
    sshProc.on('error', rejectPromise);
    sshProc.on('close', (code) => {
      sshCode = code ?? 1;
      resolvePromise();
    });
  }),
]);

done
  .then(() => {
    if (tarCode !== 0 || sshCode !== 0) {
      console.error(`\n部署失败（tar=${tarCode}, ssh=${sshCode}）。请检查 SSH 连通性、密钥权限与目录写权限。`);
      process.exit(1);
    }
    console.log('\n部署完成！线上站点与全文搜索索引已同步更新。');
  })
  .catch((err) => {
    console.error('\n执行部署命令时出错：', err.message);
    process.exit(1);
  });
