import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const ANDROID_MAIN = path.join(ROOT, 'android', 'app', 'src', 'main');
const ASSETS_WWW = path.join(ANDROID_MAIN, 'assets', 'www');
const RES_DIR = path.join(ANDROID_MAIN, 'res');
const BUILD_DIR = path.join(ROOT, 'android', 'build');
const KEYSTORE_DIR = path.join(ROOT, 'android', 'keystore');

const JDK_BIN =
  process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, 'bin', 'javac.exe'))
    ? path.join(process.env.JAVA_HOME, 'bin')
    : fs.existsSync('C:\\AndroidDev\\jdk17\\bin\\javac.exe')
    ? 'C:\\AndroidDev\\jdk17\\bin'
    : 'C:\\Program Files\\Microsoft\\jdk-17.0.21.102-hotspot\\bin';
const SDK_DIR =
  process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || 'C:\\AndroidDev\\android-sdk';
const BUILD_TOOLS = path.join(SDK_DIR, 'build-tools', '34.0.0');
const ANDROID_JAR = path.join(SDK_DIR, 'platforms', 'android-34', 'android.jar');

const JAVAC = path.join(JDK_BIN, 'javac.exe');
const JAR = path.join(JDK_BIN, 'jar.exe');
const KEYTOOL = path.join(JDK_BIN, 'keytool.exe');
const AAPT2 = path.join(BUILD_TOOLS, 'aapt2.exe');
const D8 = path.join(BUILD_TOOLS, 'd8.bat');
const ZIPALIGN = path.join(BUILD_TOOLS, 'zipalign.exe');
const APKSIGNER = path.join(BUILD_TOOLS, 'apksigner.bat');

// --- Pure Node PNG Icon Generator (Pitch Green + Stitched Hardball + Lime Badge) ---
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderMatchWalletIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const scale = size / 64;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter none
    const gy = (y + 0.5) / scale;

    for (let x = 0; x < size; x++) {
      const gx = (x + 0.5) / scale;
      let r = 0,
        g = 0,
        b = 0,
        a = 255;

      // Rounded rect mask (64x64, rx=15)
      const rad = 15;
      const qx = Math.max(rad - gx, 0, gx - (64 - rad));
      const qy = Math.max(rad - gy, 0, gy - (64 - rad));
      const rectDist = Math.hypot(qx, qy) - rad;

      if (rectDist > 0.6) {
        a = 0;
      } else {
        if (rectDist > -0.6) {
          a = Math.round(255 * Math.max(0, Math.min(1, 0.5 - rectDist)));
        }
        // Pitch Green gradient (#1A9A5C -> #0A5A37)
        const t = (gx + gy) / 128;
        r = Math.round(26 * (1 - t) + 10 * t);
        g = Math.round(154 * (1 - t) + 90 * t);
        b = Math.round(92 * (1 - t) + 55 * t);

        // Red Cricket Hardball at (30, 30), radius 17
        const bdx = gx - 30;
        const bdy = gy - 30;
        const ballDist = Math.hypot(bdx, bdy);
        if (ballDist <= 17.4) {
          const shade = Math.max(0.7, 1.08 - Math.hypot(bdx + 5, bdy + 6) / 36);
          r = Math.min(255, Math.round(230 * shade));
          g = Math.min(255, Math.round(52 * shade));
          b = Math.min(255, Math.round(66 * shade));

          // White seam stitches
          const seam1 = Math.abs(Math.hypot(gx - 12, gy - 30) - 13.5);
          const seam2 = Math.abs(Math.hypot(gx - 48, gy - 30) - 13.5);
          const dash = Math.floor(gy / 2.6) % 2 === 0;
          if (dash && (seam1 < 1.15 || seam2 < 1.15) && ballDist < 15.8) {
            r = 255;
            g = 232;
            b = 235;
          }
        }

        // Electric Lime Check Badge at (46, 46), radius 11.5
        const cdx = gx - 46;
        const cdy = gy - 46;
        const cDist = Math.hypot(cdx, cdy);
        if (cDist <= 13.2 && cDist > 11.0) {
          r = 10;
          g = 90;
          b = 55;
        } else if (cDist <= 11.0) {
          r = 194;
          g = 245;
          b = 66;

          // Dark checkmark segments: (41.5,46)->(44.8,49.3) and (44.8,49.3)->(51,43)
          const segDist = (px, py, x1, y1, x2, y2) => {
            const vx = x2 - x1;
            const vy = y2 - y1;
            const wx = px - x1;
            const wy = py - y1;
            const u = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
            return Math.hypot(px - (x1 + u * vx), py - (y1 + u * vy));
          };
          const dCheck = Math.min(
            segDist(gx, gy, 41.5, 46.0, 44.8, 49.3),
            segDist(gx, gy, 44.8, 49.3, 51.0, 43.0)
          );
          if (dCheck <= 1.45) {
            r = 16;
            g = 33;
            b = 10;
          }
        }
      }

      const off = rowStart + 1 + x * 4;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
      raw[off + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

console.log('1/6 Building standalone web bundle (vite.apk.config.ts)...');
execSync('npx vite build --config vite.apk.config.ts', {
  cwd: ROOT,
  stdio: 'inherit',
});

console.log('2/6 Patching index.html for Android WebView (API 9 - API 36)...');
fs.rmSync(ASSETS_WWW, { recursive: true, force: true });
fs.mkdirSync(ASSETS_WWW, { recursive: true });
fs.cpSync(path.join(ROOT, 'dist-apk'), ASSETS_WWW, { recursive: true });

const indexHtmlPath = path.join(ASSETS_WWW, 'index.html');
let html = fs.readFileSync(indexHtmlPath, 'utf8');
// Convert module script tag to classic defer script inside body so file:///android_asset works on old WebViews
html = html.replace(
  /<script[^>]*src="\.\/assets\/app\.js"[^>]*><\/script>/i,
  ''
);
html = html.replace(
  '</body>',
  '    <script defer src="./assets/app.js"></script>\n    <script defer src="./legacy-2010.js"></script>\n  </body>'
);
fs.writeFileSync(indexHtmlPath, html, 'utf8');

console.log('3/6 Generating multi-density PNG launcher icons (mdpi..xxxhdpi)...');
const densities = [
  ['drawable-mdpi', 48],
  ['drawable-hdpi', 72],
  ['drawable-xhdpi', 96],
  ['drawable-xxhdpi', 144],
  ['drawable-xxxhdpi', 192],
];
for (const [folder, px] of densities) {
  const dir = path.join(RES_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), renderMatchWalletIconPng(px));
}

console.log('4/6 Compiling Android resources (aapt2) and Java sources (javac + d8 --min-api 21)...');
fs.rmSync(BUILD_DIR, { recursive: true, force: true });
const resZip = path.join(BUILD_DIR, 'resources.zip');
const genJavaDir = path.join(BUILD_DIR, 'gen');
const classesDir = path.join(BUILD_DIR, 'classes');
const dexDir = path.join(BUILD_DIR, 'dex');
const unalignedApk = path.join(BUILD_DIR, 'unaligned.apk');
const alignedApk = path.join(BUILD_DIR, 'aligned.apk');
const finalApk = path.join(ROOT, 'MatchWallet.apk');

fs.mkdirSync(genJavaDir, { recursive: true });
fs.mkdirSync(classesDir, { recursive: true });
fs.mkdirSync(dexDir, { recursive: true });

execFileSync(AAPT2, ['compile', '--dir', RES_DIR, '-o', resZip], { stdio: 'inherit' });

execFileSync(
  AAPT2,
  [
    'link',
    '-I',
    ANDROID_JAR,
    '--manifest',
    path.join(ANDROID_MAIN, 'AndroidManifest.xml'),
    '--java',
    genJavaDir,
    '--min-sdk-version',
    '21',
    '--target-sdk-version',
    '34',
    '-o',
    unalignedApk,
    resZip,
  ],
  { stdio: 'inherit' }
);

const rJava = path.join(genJavaDir, 'com', 'matchwallet', 'app', 'R.java');
const mainJava = path.join(
  ANDROID_MAIN,
  'java',
  'com',
  'matchwallet',
  'app',
  'MainActivity.java'
);

execFileSync(
  JAVAC,
  [
    '-source',
    '1.8',
    '-target',
    '1.8',
    '-bootclasspath',
    ANDROID_JAR,
    '-classpath',
    ANDROID_JAR,
    '-d',
    classesDir,
    rJava,
    mainJava,
  ],
  { stdio: 'inherit' }
);

const classesJar = path.join(BUILD_DIR, 'classes.jar');
execFileSync(JAR, ['cf', classesJar, '-C', classesDir, '.'], { stdio: 'inherit' });

execSync(
  `"${D8}" --release --min-api 21 --lib "${ANDROID_JAR}" --output "${dexDir}" "${classesJar}"`,
  {
    stdio: 'inherit',
    env: { ...process.env, JAVA_HOME: path.dirname(JDK_BIN) },
  }
);

// Add classes.dex and assets/www/* with strict POSIX forward-slash ZIP entry names!
const stageZipRoot = path.join(BUILD_DIR, 'apk-stage');
fs.mkdirSync(path.join(stageZipRoot, 'assets', 'www'), { recursive: true });
fs.cpSync(path.join(dexDir, 'classes.dex'), path.join(stageZipRoot, 'classes.dex'));
fs.cpSync(ASSETS_WWW, path.join(stageZipRoot, 'assets', 'www'), { recursive: true });

const psAddPosix = [
  'Add-Type -AssemblyName System.IO.Compression;',
  'Add-Type -AssemblyName System.IO.Compression.FileSystem;',
  `$apk = [System.IO.Compression.ZipFile]::Open('${unalignedApk.replace(/'/g, "''")}', 'Update');`,
  `$root = '${stageZipRoot.replace(/'/g, "''")}';`,
  'Get-ChildItem -Path $root -Recurse -File | ForEach-Object {',
  '  $rel = $_.FullName.Substring($root.Length + 1).Replace("\\", "/");',
  '  $existing = $apk.GetEntry($rel);',
  '  if ($existing) { $existing.Delete() }',
  '  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($apk, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null',
  '};',
  '$apk.Dispose();',
].join(' ');

execFileSync('powershell.exe', ['-NoProfile', '-Command', psAddPosix], {
  stdio: 'inherit',
});

console.log('5/6 Aligning APK (zipalign 4-byte page alignment)...');
execFileSync(ZIPALIGN, ['-p', '-f', '4', unalignedApk, alignedApk], {
  stdio: 'inherit',
});

console.log('6/6 Signing APK with v1 (2010 JAR) + v2 + v3 signatures...');
fs.mkdirSync(KEYSTORE_DIR, { recursive: true });
const keystorePath = path.join(KEYSTORE_DIR, 'matchwallet-release.jks');
const ksPass = process.env.MW_KEYSTORE_PASSWORD || 'matchwallet2026';
if (!process.env.MW_KEYSTORE_PASSWORD) {
  console.warn(
    'WARN: MW_KEYSTORE_PASSWORD not set — using local default keystore password. Set MW_KEYSTORE_PASSWORD for production builds.'
  );
}

if (!fs.existsSync(keystorePath)) {
  execFileSync(
    KEYTOOL,
    [
      '-genkeypair',
      '-v',
      '-keystore',
      keystorePath,
      '-alias',
      'matchwallet',
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-storepass',
      ksPass,
      '-keypass',
      ksPass,
      '-dname',
      'CN=Match Wallet, OU=Cricket, O=MatchWallet, L=Lahore, ST=Punjab, C=PK',
    ],
    { stdio: 'inherit' }
  );
}

execSync(
  `"${APKSIGNER}" sign --ks "${keystorePath}" --ks-key-alias matchwallet --ks-pass pass:${ksPass} --key-pass pass:${ksPass} --min-sdk-version 21 --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out "${finalApk}" "${alignedApk}"`,
  {
    stdio: 'inherit',
    env: { ...process.env, JAVA_HOME: path.dirname(JDK_BIN) },
  }
);

console.log('Verifying APK signatures...');
execSync(`"${APKSIGNER}" verify --verbose --print-certs "${finalApk}"`, {
  stdio: 'inherit',
  env: { ...process.env, JAVA_HOME: path.dirname(JDK_BIN) },
});

const stat = fs.statSync(finalApk);
console.log(`\nSUCCESS! Built universal APK: ${finalApk} (${Math.round(stat.size / 1024)} KB)`);
