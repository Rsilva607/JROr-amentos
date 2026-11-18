// Lê a lista bagunçada que o cliente manda no WhatsApp e devolve linhas da ficha.
// lerWhats(texto, mangaPadrao) -> { itens: [{nome, tam, manga, qtd, modelo, conferir}], ignoradas: [linha] }
// modelo: o que vem depois de "camisa" (ex.: "1 camisa de Natal G" -> "Natal"); conferir: a leitura é um palpite
(function () {
  const L = "[\\p{L}\\d]"; // letra (com acento) ou número: fronteira de palavra de verdade
  const TAM = new RegExp(`(?<!${L})(XXGG|XXG|XGGG|XGG|XG|EXGG|EXG|GGG|GG|G[1-5]|BL|PP|P|M|G)(?!${L})`, "giu");
  // "10 anos", "10anos", "10.anos", "10-aninhos", "10a" (o "a" sozinho é palpite), "infantil 10"
  const ANOS = /(\d{1,2})\s*[.\-]?\s*(anos?|aninhos?|años?|a)(?![\p{L}])|(?<![\p{L}])inf(?:antil|\.)?\s*(\d{1,2})(?!\d)|(\d{1,2})\s*inf(?:antil)?(?![\p{L}])/giu;
  const CAMISA = /(?<![\p{L}])camis(?:a|eta)s?(?![\p{L}])/giu;
  const PALAVRA_TAM = { pequeno: "P", pequena: "P", "médio": "M", medio: "M", "média": "M", media: "M", grande: "G" };
  const PALAVRA_RE = new RegExp(`(?<!${L})(${Object.keys(PALAVRA_TAM).join("|")})(?!${L})`, "giu");
  const LONGA = /manga\s*(longa|comprida)|(?<![\p{L}])ML(?![\p{L}])|(?<![\p{L}])longa(?![\p{L}])/giu;
  const CURTA = /manga\s*curta|(?<![\p{L}])MC(?![\p{L}])|(?<![\p{L}])curta(?![\p{L}])/giu;
  const QTD = /(\d+)\s*(?:§|(?:x|un|und|unid|unidades?|p[çc]s?|pe[çc]as?)(?![\p{L}]))|(?<![\p{L}])x\s*(\d+)|\((\d+)\)/iu;
  const limpa = (s) => s.replace(/\s+/g, " ").replace(/^[\s\-–—:|/()=,.*_+]+|[\s\-–—:|/()=,.*_+]+$/g, "").replace(/\s+[-–—:|/=]+\s+/g, " ").trim();

  function limpaPrefixo(l) {
    return l
      .replace(/^\s*\[[^\]]*\]\s*[^:]{1,40}:\s*/, "")                       // [18/11/26 09:12] Fulano: ...
      .replace(/^\s*\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}\s*-\s*[^:]{1,40}:\s*/, "") // 18/11/2026 09:12 - Fulano: ...
      .replace(/^\s*(?:[-•*>]+|\d{1,3}\s*[.)º°-])\s*/u, "")                 // marcador ou numeração da lista
      .replace(/[\p{Extended_Pictographic}️‍]/gu, " ")
      .replace(/(?<![\p{L}])nome\s*[:=-]\s*/giu, " ")
      .replace(/(?<![\p{L}])(tamanho|tam\.?|tm)(?![\p{L}])\s*[:=-]?\s*/giu, " ");
  }

  function temTam(s) {
    return s.search(TAM) >= 0 || s.search(ANOS) >= 0 || s.search(PALAVRA_RE) >= 0; // search ignora lastIndex das regex globais
  }

  function lerTrecho(t, mangaPadrao) {
    let s = " " + t + " ", tam = "", qtd = 1, conferir = false;
    const mangas = [];
    if (s.search(LONGA) >= 0) { mangas.push("Longa"); s = s.replace(LONGA, " "); }
    if (s.search(CURTA) >= 0) { mangas.push("Curta"); s = s.replace(CURTA, " "); }
    const semNome = /sem\s+nome/iu.test(s); s = s.replace(/sem\s+nome/giu, " ");
    s = s.replace(CAMISA, " § "); // marca onde estava "camisa": antes é o nome, depois é o modelo

    const q = s.match(QTD);
    if (q) { qtd = parseInt(q[1] || q[2] || q[3]); s = s.replace(q[0], q[0].includes("§") ? " § " : " "); }

    let m;
    if ((m = [...s.matchAll(ANOS)].pop())) {
      tam = `${parseInt(m[1] || m[3] || m[4])} anos`; s = s.replace(m[0], " ");
      if (!m[1] || m[2].toLowerCase() === "a") conferir = true;
    }
    if (!tam && (m = [...s.matchAll(TAM)].pop())) { tam = m[1].toUpperCase(); s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length); }
    if (!tam && (m = [...s.matchAll(PALAVRA_RE)].pop())) { tam = PALAVRA_TAM[m[1].toLowerCase()]; s = s.replace(m[0], " "); }

    const soltos = [...s.matchAll(/(?<![\p{L}\d])(\d{1,3})(?![\p{L}\d])/gu)];
    if (tam && soltos.length && !q) { qtd = parseInt(soltos[0][1]); s = s.replace(soltos[0][0], " "); } // "Silva 1.G", "JOAO G 2"
    else if (!tam && soltos.length === 1) { // "Lolo 10": número sozinho vira tamanho infantil, para conferir
      const n = parseInt(soltos[0][1]); tam = n <= 16 ? `${n} anos` : String(n); conferir = true; s = s.replace(soltos[0][0], " ");
    } else if (!tam && soltos.length > 1) { // "Anderson 2 10": não dá para saber qual é qual; fica o texto como veio
      return (mangas.length ? mangas : [mangaPadrao || ""]).map(manga => ({ nome: limpa(t), tam: "", manga, qtd: 1, modelo: "", conferir: true }));
    }

    const [antes, ...depois] = s.split("§");
    let nome = limpa(antes);
    const resto = limpa(depois.join(" ")).replace(/^(de|da|do|com)\s+/iu, "");
    const modelo = resto ? resto.charAt(0).toUpperCase() + resto.slice(1).toLowerCase() : "";
    if (semNome) nome = "";
    if (/\d/.test(nome)) conferir = true; // número que sobrou no nome ("Bispo 001")
    if (!tam && !mangas.length) return null;
    return (mangas.length ? mangas : [mangaPadrao || ""]).map(manga => ({ nome, tam, manga, qtd: qtd || 1, modelo, conferir }));
  }

  // Texto colado sem as quebras de linha: separa em "[hora, data] Fulano:" e na numeração 1- 2- 3- da lista
  function separarGrudado(texto) {
    const linhas = [];
    for (const l of texto.replace(/(?<=\S)\s*(?=\[[^\]\n]{4,40}\]\s*[^:\n\]]{1,40}:)/g, "\n").split(/\r?\n/)) {
      const ini = l.match(/^\s*1\s*([-)])/);
      if (!ini) { linhas.push(l); continue; }
      // procura "2-", depois "3-"...; o número seguinte é que decide, então "g2-" e "g25-" separam certo
      const cortes = [0];
      for (let k = 2, de = ini[0].length; ; k++) {
        const i = l.indexOf(k + ini[1], de);
        if (i < 0) break;
        cortes.push(i); de = i + String(k).length + 1;
      }
      if (cortes.length < 3) { linhas.push(l); continue; }
      cortes.forEach((c, j) => linhas.push(l.slice(c, cortes[j + 1])));
    }
    return linhas;
  }

  function lerWhats(texto, mangaPadrao = "") {
    const itens = [], ignoradas = [];
    for (const bruta of separarGrudado(String(texto))) {
      const linha = limpaPrefixo(bruta).trim();
      if (!linha) continue;
      const partes = linha.split(/[;,]/);
      const trechos = partes.filter(temTam).length > 1 ? partes : [linha];
      for (const t of trechos) {
        if (!t.trim()) continue;
        const r = lerTrecho(t, mangaPadrao);
        if (r) itens.push(...r); else ignoradas.push(bruta.trim());
      }
    }
    return { itens, ignoradas };
  }

  if (typeof module !== "undefined") module.exports = lerWhats; else window.lerWhats = lerWhats;
})();
