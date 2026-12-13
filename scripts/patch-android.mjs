// Ajusta el proyecto Android que genera `npx cap add android`:
// horizontal, pantalla completa, icono propio, versión y firma.
// Uso: VERSION_CODE=12 VERSION_NAME=0.2.12 node scripts/patch-android.mjs
import fs from 'fs';
import path from 'path';

const A = 'android/app';
const must = (cond, msg) => { if (!cond) { console.error('patch-android:', msg); process.exit(1); } };
must(fs.existsSync(A), 'falta android/: ejecuta antes `npx cap add android`');
const cfg = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));

// 1) MainActivity propia
const find = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? find(path.join(dir, e.name)) : e.name === 'MainActivity.java' ? [path.join(dir, e.name)] : []);
const main = find(`${A}/src/main/java`)[0];
must(main, 'no se encontró MainActivity.java');
fs.writeFileSync(main, fs.readFileSync('native/android/MainActivity.java', 'utf8').replace('__PACKAGE__', cfg.appId));

// 2) Solo horizontal
const mf = `${A}/src/main/AndroidManifest.xml`;
let m = fs.readFileSync(mf, 'utf8');
if (!m.includes('screenOrientation')) m = m.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"');
fs.writeFileSync(mf, m);

// 3) Versión y firma
const bf = `${A}/build.gradle`;
let b = fs.readFileSync(bf, 'utf8');
const vc = process.env.VERSION_CODE || '1', vn = process.env.VERSION_NAME || '0.0.0';
b = b.replace(/versionCode \d+/, `versionCode ${vc}`).replace(/versionName "[^"]*"/, `versionName "${vn}"`);
b = b.replace('minifyEnabled true', 'minifyEnabled false');
if (!b.includes('signingConfigs')) {
  b = b.replace(/android \{\n/, `android {
    signingConfigs {
        stable {
            if (System.getenv("KEYSTORE_FILE")) {
                storeFile file(System.getenv("KEYSTORE_FILE"))
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEYSTORE_PASSWORD")
            }
        }
    }
`);
  // sin llave propia se firma con la de depuración para que el APK se pueda instalar igualmente
  b = b.replace(/release \{\n/, 'release {\n            signingConfig System.getenv("KEYSTORE_FILE") ? signingConfigs.stable : signingConfigs.debug\n');
}
fs.writeFileSync(bf, b);

// 4) Icono, pantalla de inicio y color de fondo
const copy = (src, dst) => {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copy(s, d); } else fs.copyFileSync(s, d);
  }
};
copy('native/android/res', `${A}/src/main/res`);
console.log(`Android listo: ${cfg.appId} v${vn} (${vc})`);
