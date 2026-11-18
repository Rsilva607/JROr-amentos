// Teste do leitor do WhatsApp: node ler-whats.test.js
const assert = require("assert");
const lerWhats = require("./ler-whats.js");

const msg = `[18/11/2026 09:12] Cliente: Bom dia! Segue a lista das camisetas
Tio Dani XGGG manga longa
18/11/2026 09:13 - Cliente: Diogo - M
• Vine 9 anos
2) Waguinho G
Tininh@ tam G 😁
Lolo - 10 anos
Mariazinha 9anos
wesley gg
Silva G, Playboy G
Ailton GG ML
Willian XG (2)
Mônica P
2 G sem nome
Zé médio
Kaká 10
obrigado!!`;

const { itens, ignoradas } = lerWhats(msg, "Curta");
const ver = itens.map(i => `${i.nome}|${i.tam}|${i.manga}|${i.qtd}`);
assert.deepStrictEqual(ver, [
  "Tio Dani|XGGG|Longa|1",
  "Diogo|M|Curta|1",
  "Vine|9 anos|Curta|1",
  "Waguinho|G|Curta|1",
  "Tininh@|G|Curta|1",
  "Lolo|10 anos|Curta|1",
  "Mariazinha|9 anos|Curta|1",
  "wesley|GG|Curta|1",
  "Silva|G|Curta|1",
  "Playboy|G|Curta|1",
  "Ailton|GG|Longa|1",
  "Willian|XG|Curta|2",
  "Mônica|P|Curta|1",
  "|G|Curta|2",
  "Zé|M|Curta|1",
  "Kaká|10|Curta|1",
]);
assert.deepStrictEqual(ignoradas, ["[18/11/2026 09:12] Cliente: Bom dia! Segue a lista das camisetas", "obrigado!!"]);

// manga curta e longa na mesma linha viram duas peças
assert.deepStrictEqual(lerWhats("Tio Dani GG manga longa e manga curta").itens.map(i => i.manga), ["Longa", "Curta"]);
console.log("ok:", itens.length, "itens");
