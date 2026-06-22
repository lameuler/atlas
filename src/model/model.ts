
import type {
    SourceReference,
} from 'typedoc'

import { Docs, DocsBlock, DocsHeading } from './docs.js'
import { Excerpt } from './excerpts.js'

export interface EntryPoint extends Named {
    kind: 'entry'
    exports: NamedList
    groups: ExportGroup[]
    docs?: DocsBlock
}

export interface Named {
    name: string
    id?: number
    parent?: Named
    heading: {
        depth: number
        slug?: string | false
        text?: string
        code?: boolean
    }
    href?: string
    kind: 'member' | 'export' | 'entry'
    declarations: (Declaration | ContainerDeclaration)[]
    headings: {
        depth: number
        slug: string
        text: string
    }[]
    release?: {
        name: string
        url?: string
    }
}

export type DeclarationKind =
    | 'Entry'
    | 'Class'
    | 'Interface'
    | 'Type'
    | 'Function'
    | 'Variable'
    | 'Property'
    | 'Accessor'
    | 'Method'
    | 'Constructor'
    | 'Index'
    | 'Call'

export interface Declaration {
    parent: Named
    id?: number
    heading: {
        depth: number
        slug?: string | false
        text: string // eg Signature / Class Signature / Function Signature
    }
    kind: Omit<DeclarationKind, 'Class' | 'Interface'>
    excerpt: Excerpt
    docs: Docs
    source: SourceReference | undefined
    inheritedFrom?: {
        id: number
        name: string
        href?: string
    }
}

export interface ContainerDeclaration extends Declaration {
    kind: 'Class' | 'Interface'
    members: NamedList
    staticMembers: NamedList
    constructors?: Named
    indexSignatures?: Named
    callSignatures?: Named
}

export class NamedList extends Array<Named> {
    constructor(public heading: { depth: number; slug?: string | false; text: string }) {
        super()
    }
}

export function isContainer(declaration: Declaration): declaration is ContainerDeclaration {
    return declaration.kind === 'Class' || declaration.kind === 'Interface'
}
export function isEntry(named: Named): named is EntryPoint {
    return (
        named.kind === 'entry' &&
        'exports' in named &&
        Array.isArray(named.exports) &&
        'groups' in named &&
        Array.isArray(named.groups)
    )
}
export class ExportGroup {
    heading: DocsHeading
    declarations: Declaration[]
    constructor(name: string, declarations?: Declaration[]) {
        this.heading = {
            depth: 5,
            text: name + ':',
            slug: false,
        }
        this.declarations = declarations ?? []
    }
    add(declaration: Declaration) {
        this.declarations.push(declaration)
    }
    isEmpty() {
        return this.declarations.length === 0
    }
}
