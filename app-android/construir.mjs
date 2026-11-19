// Gera o APK do app nativo (Kotlin + Compose) com Gradle.
// Uso: npm run apk   — precisa do JDK, do Android SDK (~/AndroidSdk) e do Gradle (~/ferramentas/gradle-8.10.2).
// O kit do Android não abre caminhos com acento ("Orçamento JR Comunicação"): copia o projeto para uma pasta temporária sem acento.
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
const SDK = process.env.ANDROID_HOME || join(homedir(), 'AndroidSdk')
const GRADLE = process.env.GRADLE || join(homedir(), 'ferramentas', 'gradle-8.10.2', 'bin', process.platform === 'win32' ? 'gradle.bat' : 'gradle')
const OBRA = join(tmpdir(), 'jr-app-nativo')
const versao = JSON.parse(readFileSync(join(AQUI, '..', 'package.json'), 'utf8')).version
const SAIDA = join(AQUI, '..', 'dist', `JR Orçamentos ${versao}.apk`)
const so = process.argv[2] === 'debug' ? 'Debug' : process.argv[2] === 'usb' ? 'Usb' : 'Release'

if (!existsSync(join(homedir(), '.jr-android', 'jr-orcamentos.keystore'))) throw new Error('Falta a chave de assinatura em ~/.jr-android (sem ela o celular não atualiza o app)')

// copia só o código (mantém o cache de compilação da pasta temporária)
rmSync(join(OBRA, 'app', 'src'), { recursive: true, force: true })
mkdirSync(OBRA, { recursive: true })
for (const n of ['settings.gradle.kts', 'build.gradle.kts', 'gradle.properties', 'app']) {
  cpSync(join(AQUI, n), join(OBRA, n), { recursive: true, filter: (o) => !/[\\/]build([\\/]|$)/.test(relative(AQUI, o)) })
}
writeFileSync(join(OBRA, 'local.properties'), `sdk.dir=${SDK.replaceAll('\\', '\\\\').replace(':', '\\:')}\n`)

execFileSync(GRADLE, [`assemble${so}`, `-Pversao=${versao}`, '--console=plain', '-q'], { cwd: OBRA, stdio: 'inherit', shell: true, env: { ...process.env, ANDROID_HOME: SDK } })

const apk = join(OBRA, 'app', 'build', 'outputs', 'apk', so.toLowerCase(), `app-${so.toLowerCase()}.apk`)
mkdirSync(dirname(SAIDA), { recursive: true })
copyFileSync(apk, so === 'Release' ? SAIDA : SAIDA.replace('.apk', ' (teste).apk'))
console.log(`\nAPK pronto: ${relative(process.cwd(), so === 'Release' ? SAIDA : SAIDA.replace('.apk', ' (teste).apk'))}`)
