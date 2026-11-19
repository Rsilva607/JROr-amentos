// Gera o APK do app do celular sem Gradle: aapt2 (recursos) -> javac -> d8 (dex) -> zipalign -> apksigner.
// Uso: node android/construir.mjs   (precisa do JDK e do Android SDK: platforms;android-34 e build-tools;35.0.0)
// A chave de assinatura fica FORA do projeto (~/.jr-android): sem a mesma chave o celular não aceita atualizar o app.
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(homedir(), 'AndroidSdk')
const BT = join(SDK, 'build-tools', '35.0.0')
const JAR = join(SDK, 'platforms', 'android-34', 'android.jar')
// O aapt2 não abre caminhos com acento ("Orçamento JR Comunicação"): monta tudo numa pasta temporária sem acento.
const OUT = join(tmpdir(), 'jr-orcamentos-apk')
const FONTE = join(OUT, 'fonte')
const CHAVES = join(homedir(), '.jr-android')
const versao = JSON.parse(readFileSync(join(AQUI, '..', 'package.json'), 'utf8')).version
const SAIDA = join(AQUI, '..', 'dist', `JR Orçamentos ${versao}.apk`)
const exe = (n) => join(BT, process.platform === 'win32' ? (n === 'd8' || n === 'apksigner' ? `${n}.bat` : `${n}.exe`) : n)

for (const p of [BT, JAR]) if (!existsSync(p)) throw new Error(`Falta no Android SDK: ${p}`)
/** jar e keytool podem não estar no PATH (só java/javac estão): usa os do JDK. */
const jdk = (n) => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', n) : n)
const rodar = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', shell: cmd.endsWith('.bat') })

rmSync(OUT, { recursive: true, force: true })
mkdirSync(join(OUT, 'gen'), { recursive: true })
mkdirSync(join(OUT, 'classes'), { recursive: true })
for (const n of ['res', 'src', 'AndroidManifest.xml']) cpSync(join(AQUI, n), join(FONTE, n), { recursive: true })

// 1. recursos
rodar(exe('aapt2'), ['compile', '--dir', join(FONTE, 'res'), '-o', join(OUT, 'res.zip')])
rodar(exe('aapt2'), ['link', '-I', JAR, '--manifest', join(FONTE, 'AndroidManifest.xml'), '--java', join(OUT, 'gen'),
  '--version-code', String(versao.split('.').reduce((a, n) => a * 100 + Number(n), 0)), '--version-name', versao,
  '-o', join(OUT, 'base.apk'), join(OUT, 'res.zip')])

// 2. java -> class -> dex
const javas = []
const listar = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) listar(p); else if (p.endsWith('.java')) javas.push(p) } }
listar(join(FONTE, 'src')); listar(join(OUT, 'gen'))
rodar(jdk('javac'), ['--release', '11', '-encoding', 'UTF-8', '-classpath', JAR, '-d', join(OUT, 'classes'), ...javas])
execFileSync(jdk('jar'), ['cf', join(OUT, 'classes.jar'), '-C', join(OUT, 'classes'), '.'], { stdio: 'inherit' }) // um .jar: os nomes com $ não passam pelo .bat
rodar(exe('d8'), ['--release', '--min-api', '29', '--lib', JAR, '--output', OUT, join(OUT, 'classes.jar')])

// 3. põe o classes.dex no APK, alinha e assina
execFileSync(jdk('jar'), ['-u0Mf', join(OUT, 'base.apk'), 'classes.dex'], { cwd: OUT, stdio: 'inherit' })
rodar(exe('zipalign'), ['-f', '-p', '4', join(OUT, 'base.apk'), join(OUT, 'alinhado.apk')])

mkdirSync(CHAVES, { recursive: true })
const ks = join(CHAVES, 'jr-orcamentos.keystore'), arqSenha = join(CHAVES, 'senha.txt')
if (!existsSync(ks)) {
  writeFileSync(arqSenha, randomBytes(18).toString('base64url'))
  rodar(jdk('keytool'), ['-genkeypair', '-keystore', ks, '-alias', 'jr', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
    '-storepass', readFileSync(arqSenha, 'utf8'), '-dname', 'CN=JR Comunicacao Visual, O=JR, C=BR'])
}
const senha = readFileSync(arqSenha, 'utf8').trim()
mkdirSync(dirname(SAIDA), { recursive: true })
const assinado = join(OUT, 'assinado.apk')
rodar(exe('apksigner'), ['sign', '--ks', ks, '--ks-key-alias', 'jr', '--ks-pass', `pass:${senha}`, '--out', assinado, join(OUT, 'alinhado.apk')])
rodar(exe('apksigner'), ['verify', assinado])
copyFileSync(assinado, SAIDA)
console.log(`\nAPK pronto: ${relative(process.cwd(), SAIDA)}`)
