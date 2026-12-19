// Turns Chinese chess commentary ("马f3", "象吃c6", "短易位") into the English words the
// move reader understands ("knight f3", "bishop takes c6", "castles"). Works for
// Simplified and Traditional characters. Text with no Chinese in it is left alone.

const HAS_CJK = /[\u3400-\u9fff\uf900-\ufaff]/;

const CN_DIGITS: Record<string, string> = { 一: "1", 二: "2", 两: "2", 兩: "2", 三: "3", 四: "4", 五: "5", 六: "6", 七: "7", 八: "8" };

// A square right after this point: "f3", "F 3", "e四", "ｅ４" (full-width is folded earlier).
const SQUARE_AHEAD = "(?=\\s*(?:走到|跳到|走|跳|到|去|来|來|出|上|进|進|至|吃掉|吃|拿|换|換|兑|兌)?\\s*[a-hA-H]\\s*[1-8一二三四五六七八])";
// Each piece name, and the characters that, just before it, make it an ordinary word
// instead (然后 "then", 之后 "after", 好象 "seems", 现象 "sign").
const PIECES: [string, string, string][] = [
  ["国王|國王|王", "king", ""],
  ["皇后|王后|后|後", "queen", "然之以最前背随隨落先稍往今午"],
  ["城堡|车|車", "rook", "开開下上汽火"],
  ["主教|象", "bishop", "好印对對现現想景气氣大小图圖抽"],
  ["骑士|騎士|马|馬", "knight", "人兵"],
  ["小兵|兵|卒", "pawn", "士官"],
];

const PHRASES: [RegExp, string][] = [
  // Castling, long side first.
  [/(?:王车|王車)?长易位|(?:王车|王車)?長易位|长程易位|長程易位|后翼易位|後翼易位/g, " castles queenside "],
  [/(?:王车|王車)?短易位|短程易位|王翼易位/g, " castles "],
  [/王车易位|王車易位|易位/g, " castles "],
  [/将军|將軍|将死|將死/g, " check "],
  [/白方|白棋/g, " white "],
  [/黑方|黑棋/g, " black "],
  // Words that start a side variation.
  [/如果|假如|要是|万一|萬一/g, " if "],
  [/或者|或是/g, " alternatively "],
  [/另一种|另一種|另外一种|另外一種|另外/g, " another "],
  [/变例|變例|变化|變化|分支/g, " variation "],
  [/回到/g, " back "],
  [/而不是|不是/g, " instead "],
  [/而是|但是|不过|不過/g, " but "],
  [/吃掉|吃回|吃/g, " takes "],
  [/兑换|兌換|交换|交換/g, " takes "],
];

export function hasChinese(text: string): boolean {
  return HAS_CJK.test(text);
}

export function normalizeChinese(text: string): string {
  if (!HAS_CJK.test(text)) return text;
  let s = text.normalize("NFKC"); // full-width ｅ４ -> e4

  // Squares: "e四" -> "e4", "E 4" -> "e4".
  s = s.replace(/([a-hA-H])\s*([1-8一二三四五六七八])(?![0-9])/g, (_, f: string, r: string) => ` ${f.toLowerCase()}${CN_DIGITS[r] ?? r} `);

  for (const [re, word] of PHRASES) s = s.replace(re, word);

  // Piece names, only when a square follows so that 好象 or 然后 are not read as pieces.
  for (const [names, word, notAfter] of PIECES) {
    const guard = notAfter ? `(?<![${notAfter}])` : "";
    s = s.replace(new RegExp(`${guard}(?:${names})${SQUARE_AHEAD}`, "g"), ` ${word} `);
    // "象 takes c6" (吃 was already replaced above).
    s = s.replace(new RegExp(`${guard}(?:${names})(?=\\s*takes\\b)`, "g"), ` ${word} `);
  }

  // "到f3" / "走f3": a move word just before a square.
  s = s.replace(/(?:走到|跳到|走|跳|到|去|进|進|至)(?=\s*[a-h][1-8]\b)/g, " to ");

  // Any other Chinese becomes a neutral word, so words on either side don't run together.
  s = s.replace(/[\u3400-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef，。、！？；：“”‘’（）]+/g, " zz ");
  return s.replace(/\s+/g, " ").trim();
}
