/**
 * This is the documentation for `astro-pdf`.
 *
 * See {@link Options} for the configuration options.
 *
 * > [!IMPORTANT]
 * > These docs are a work in progress and may not be complete
 * @module
 */
import type EventEmitter from 'node:events'

import type { AstroIntegration } from 'astro'
import type { LocalImageProps } from 'astro/assets'
import type {
    Options,
    PageOptions,
} from './options.js'
import _other, { Other } from './other/index.js'

/**
 * The other entrypoint of
 * @remarks
 * Returns the value of {@link _other | astro\n-pdf/other } oh
 */
export function other(): Other {
    return _other
}

/**
 * Super real type
 *
 * @remarks
 *
 * Consider using {@link FakeClass.what }
 *
 * See also: {@link https://github.com/microsoft/tsdoc}
 */
export type FakeType = {
    emitter: EventEmitter
    other: Awaited<ReturnType<typeof import('shiki/engine/oniguruma').createOnigurumaEngine>>
    props: LocalImageProps<unknown>
    maker: {
        new <T>(old: T): T
        <R>(r: { new (): R }): R
    }
    // eslint-disable-next-line @typescript-eslint/no-misused-new
    constructor(): FakeType
}

/**
 * An extremely real&trade; interface. &copy;
 *
 * > [!NOTE]
 * > This is not a real interface
 *
 * @typeParam T - the type contained by `FakeInterface`
 */
export interface FakeInterface<T> {
    new <R>(r: { new (): R }): T
    /**
     * Process an array of T
     *
     * @example
     * ```ts
     * const f: FakeInterface<string> = ...
     * f(['a', 'b', 'c'])
     * ```
     *
     * @example
     * This can be used in many ways
     * ```ts
     * const f: FakeInterface<string|number> = ...
     * f([1, 2, 3, 'go!'])
     * ```
     */
    (n: T[]): void
    [n: number]: { new (): T[] }
    // eslint-disable-next-line @typescript-eslint/no-misused-new
    constructor(): T
    FakeInterface: 'string'
    get a(): number
    /**
     * @example
     * f.a = '1'
     * console.log(f.a) // 1
     *
     * @param n - String value to be converted to number
     */
    set a(n: string)
    /**
     * @interface
     * */
    opts: {
        a: string
        b: number
    }
    /**
     * fn
     *
     * @remarks
     * This is a very versatile function
     *
     * @returns nothing
     *
     * @param a - Array of items to be converted to string
     * @param b - Function to convert each item to string
     *
     * @typeParam T - The type of each item to be converted to string
     * @alpha
     */
    fn: { <T>(a: T[], b: (t: T) => string): string[] } | false
    /**
     * Convert a number to a string
     * @param n The number to convert to string
     */
    convert(n: number): string
    /**
     * Convert a string to a number
     * @param s The string to convert to number
     * @beta
     */
    convert(s: string): number
}

const f: FakeInterface<string> = {} as FakeInterface<string>
f.constructor()

/**
 * @remarks
 * > [!NOTE]
 * > This is not a real class
 */
export class FakeClass<T> {
    constructor(protected t: T) {}
    what(t: T): { new (t: T): FakeClass<T> } {
        void t
        return FakeClass
    }
    static what() {
        return ''
    }
}

export const EnumAtHome = {
    A: 'a',
    B: 'b',
} as const

export type EnumAtHome = (typeof EnumAtHome)[keyof typeof EnumAtHome]

/**
 * **this is important**. like _reallyyyy_ important
 *
 * @remarks
 * |a |b |
 * |--|--|
 * |1 | 2|
 *
 * ok then... --- this is the way
 * ``whatt``
 * ``or''
 *
 * > hey
 * > there
 *
 * ---
 *
 * @param options - `astro-pdf` options
 * @returns The `astro-pdf` Astro integration.
 *
 * @public
 */
export default function pdf(options: Options): AstroIntegration {
    void options
    return {
        name: 'astro-pdf',
        hooks: {
            'astro:config:done': () => {
            },
            'astro:build:done': async () => {
                
            },
        },
    }
}

export type { Options, PageOptions }
export type {
    PagesEntry,
    PagesFunction,
    PagesMap,
    PDFOptions,
    NewOptions,
    OutputOptions,
    OutputEntries,
} from './options.js'
export type { ServerOutput } from './server.js'
