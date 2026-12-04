import { Remotes } from "remotes";

declare global {

    const ModuleRemotes = Remotes

    const g2entry: string;
    const g3entry: string;
    const g4entry: string;
    const g5entry: string;
    const pocentry: string;
    /** URL do broker com o token; vazia quando BROKER_URL não está definida. */
    const brokerUrl: string;
    const shellPinSha256: string;
}

export { }
