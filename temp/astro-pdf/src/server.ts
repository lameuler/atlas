/**
 * {@link Options.server}
 */
export interface ServerOutput {
    url?: URL
    close?: () => unknown | Promise<unknown>
}
