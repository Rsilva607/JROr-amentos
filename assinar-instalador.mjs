// Assina o instalador da versão do package.json para a atualização pela rede: grava "<instalador>.sig" ao lado dele.
// Os dois arquivos vão juntos para a pasta "atualizacao" do banco. A conferência fica em src/main/atualizacao.ts.
import { createHash, sign } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

const chave = join(homedir(), '.jr-atualizacao', 'chave-privada.pem')
if (!existsSync(chave)) throw new Error('Falta a chave de assinatura em ~/.jr-atualizacao (sem ela os PCs não aceitam a atualização)')
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const exe = join('dist', `JR Orçamentos Setup ${version}.exe`)
const h = createHash('sha256')
for await (const pedaco of createReadStream(exe)) h.update(pedaco)
// o nome do arquivo (com a versão) entra na assinatura: renomear um instalador antigo invalida a assinatura
const assinado = Buffer.concat([h.digest(), Buffer.from(basename(exe).normalize('NFC'))])
writeFileSync(`${exe}.sig`, sign(null, assinado, readFileSync(chave)).toString('base64'))
console.log(`Assinado: ${exe}.sig`)
