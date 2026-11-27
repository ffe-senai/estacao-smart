// @ts-check
// Conexão com o broker, com reconexão por backoff exponencial (2s, 4s, 8s... teto de 30s).
import WebSocket from "ws";

/**
 * @param {string} url URL completa, com ?token=
 * @param {(msg: unknown) => void} aoReceber
 */
export function conectarBroker(url, aoReceber) {
  /** @type {WebSocket | null} */
  let socket = null;
  let tentativas = 0;
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  let encerrado = false;

  const abrir = () => {
    socket = new WebSocket(url);
    socket.on("open", () => {
      tentativas = 0;
      console.log("[broker] conectado");
    });
    socket.on("message", (raw) => {
      try {
        aoReceber(JSON.parse(raw.toString()));
      } catch {
        // mensagem malformada é descartada
      }
    });
    socket.on("close", (code, reason) => {
      if (encerrado) return;
      tentativas += 1;
      const espera = Math.min(2000 * 2 ** (tentativas - 1), 30000);
      const motivo = reason.length ? ` (${code} ${reason})` : ` (${code})`;
      console.log(`[broker] desconectado${motivo}. Reconectando em ${espera / 1000}s`);
      timer = setTimeout(abrir, espera);
    });
    socket.on("error", (err) => console.error("[broker] erro:", err.message));
  };
  abrir();

  return {
    /** Envia se estiver conectado; retorna false se não enviou. @param {unknown} msg */
    enviar(msg) {
      if (socket?.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify(msg));
      return true;
    },
    fechar() {
      encerrado = true;
      clearTimeout(timer);
      socket?.close();
    },
  };
}
