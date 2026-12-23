// Código SHA-256 de um arquivo, feito no próprio aparelho com a WebCrypto. O arquivo nunca sai do aparelho:
// só o código (64 letras e números) pode ser consultado numa base pública.
// Testado no Node (tests/hash.test.cjs).
(function (raiz, fabrica) {
  const modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.Seg = raiz.Seg || {}).hash = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function crypto() {
    if (typeof globalThis !== "undefined" && globalThis.crypto && globalThis.crypto.subtle) return globalThis.crypto;
    return require("node:crypto").webcrypto;
  }

  function hex(buffer) {
    return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function sha256(dados) {
    const bytes = dados instanceof ArrayBuffer || ArrayBuffer.isView(dados) ? dados : new TextEncoder().encode(String(dados));
    return hex(await crypto().subtle.digest("SHA-256", bytes));
  }

  function valido(codigo) {
    return /^[a-f0-9]{64}$/.test(String(codigo || ""));
  }

  // "a1b2c3d4…e5f6" para caber na tela.
  function curto(codigo) {
    return valido(codigo) ? codigo.slice(0, 10) + "…" + codigo.slice(-6) : String(codigo || "");
  }

  function tamanho(bytes) {
    if (!(bytes >= 0)) return "";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
  }

  return { sha256, hex, valido, curto, tamanho };
});
