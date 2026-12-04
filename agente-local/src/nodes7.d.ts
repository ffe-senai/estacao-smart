// Tipos mínimos do nodes7 (o pacote não publica tipos).
declare module "nodes7" {
  type Valores = Record<string, unknown>;
  export default class NodeS7 {
    constructor(opcoes?: { silent?: boolean; debug?: boolean });
    initiateConnection(
      params: { host: string; port: number; rack: number; slot: number },
      callback: (err?: Error) => void,
    ): void;
    setTranslationCB(cb: (tag: string) => string | undefined): void;
    addItems(items: string | string[]): void;
    readAllItems(callback: (anythingBad: boolean, values: Valores) => void): void;
    writeItems(items: string | string[], values: unknown, callback: (anythingBad: boolean) => void): void;
    dropConnection(callback?: () => void): void;
  }
}
