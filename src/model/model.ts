import Slugger, { slug } from 'github-slugger'
import {
    Application,
    DeclarationReflection,
    ReflectionKind,
    ReflectionSymbolId,
    ReflectionSymbolIdString,
    SignatureReflection,
    SourceReference,
} from 'typedoc'

import { getEntryPathname } from '../util.js'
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

function getDeclarationKind(refKind: ReflectionKind): DeclarationKind | undefined {
    const map: Partial<Record<ReflectionKind, DeclarationKind>> = {
        [ReflectionKind.Accessor]: 'Accessor',
        [ReflectionKind.Class]: 'Class',
        // [ReflectionKind.Constructor]: 'Constructor',
        [ReflectionKind.Function]: 'Function',
        [ReflectionKind.Interface]: 'Interface',
        [ReflectionKind.Method]: 'Method',
        [ReflectionKind.Property]: 'Property',
        [ReflectionKind.TypeAlias]: 'Type',
        [ReflectionKind.Variable]: 'Variable',
    }
    // TODO different kind for get and set (to do Get/Getter Signature: Set/Setter Signature:)
    return map[refKind]
}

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
export function getExportGroups(exports: NamedList) {
    const classes = new ExportGroup('Classes')
    const interfaces = new ExportGroup('Interfaces')
    const types = new ExportGroup('Type Aliases')
    const functions = new ExportGroup('Functions')
    const variables = new ExportGroup('Variables')
    const others = new ExportGroup('Others')
    for (const named of exports) {
        for (const declaration of named.declarations) {
            switch (declaration.kind) {
                case 'Class':
                    classes.add(declaration)
                    break
                case 'Interface':
                    interfaces.add(declaration)
                    break
                case 'Type':
                    types.add(declaration)
                    break
                case 'Function':
                    functions.add(declaration)
                    break
                case 'Variable':
                    variables.add(declaration)
                    break
                default:
                    others.add(declaration)
            }
        }
    }
    return [classes, interfaces, types, functions, variables].filter((group) => !group.isEmpty())
}

function getInheritedFrom(reflection: DeclarationReflection | SignatureReflection) {
    const source = reflection.inheritedFrom?.reflection
    if (source) {
        let parent = source.parent
        while (parent) {
            if (parent.kindOf([ReflectionKind.Class, ReflectionKind.Interface])) {
                return {
                    id: source.id,
                    name: parent.name,
                }
            }
            parent = parent.parent
        }
    }
}

class NamedMap {
    private readonly map = new Map<string | symbol, Named>()

    constructor(
        readonly kind: Named['kind'],
        readonly parent: Named,
        readonly depth: number = 1,
        readonly options: { comments?: boolean } = {},
    ) {}

    get(name: string, id: number): Named {
        const named = this.map.get(name)
        if (named) {
            return named
        } else {
            const named: Named = {
                name: name,
                id: id,
                parent: this.parent,
                kind: this.kind,
                declarations: [],
                heading: { depth: 3, code: true },
                headings: [],
            }
            if (this.depth < 1) {
                named.heading = { depth: 1 }
            } else if (this.depth > 1) {
                named.heading = { depth: 4, code: true }
            }
            this.map.set(name, named)
            return named
        }
    }
    addDeclaration(ref: DeclarationReflection | SignatureReflection) {
        const decRef = ref instanceof SignatureReflection ? ref.parent : ref
        const kind = getDeclarationKind(decRef.kind)
        if (!kind) return
        if (ref.inheritedFrom && !ref.inheritedFrom.reflection) {
            return
        }

        const name = this.depth > 1 ? this.parent.name + '.' + ref.name : ref.name
        const named = this.get(name, decRef.id)
        const declaration: Declaration = {
            parent: named,
            id: ref.id,
            heading: { depth: 5, slug: false, text: 'Signature:' },
            kind,
            excerpt: Excerpt.of(ref, { comments: this.options.comments, space: 4 }),
            docs: Docs.of(ref, named.kind === 'member'),
            source: ref.sources?.[Math.min(named.declarations.length, ref.sources.length - 1)],
            inheritedFrom: getInheritedFrom(ref),
        }
        if (this.depth === 0) {
            declaration.heading = { depth: 2, text: 'Signature' }
        }

        if (ref.isDeclaration() && (kind === 'Class' || kind === 'Interface')) {
            const members = new NamedMap('member', named, undefined, this.options)
            const staticMembers = new NamedMap('member', named, undefined, this.options)
            const constructors: Named = {
                name: 'Constructors',
                parent: named,
                kind: 'member',
                heading: { depth: 3 },
                headings: [],
                declarations: [],
            }
            for (const child of ref.children ?? []) {
                const signatures = child.getNonIndexSignatures()
                if (signatures.length > 0) {
                    for (const signature of signatures) {
                        if (signature.inheritedFrom && !signature.inheritedFrom.reflection) {
                            continue
                        }
                        if (child.kind === ReflectionKind.Constructor) {
                            constructors.declarations.push({
                                parent: constructors,
                                id: signature.id,
                                heading: { depth: 5, slug: false, text: 'Signature:' },
                                kind: 'Constructor',
                                excerpt: Excerpt.of(signature, {
                                    comments: this.options.comments,
                                    space: 4,
                                }),
                                docs: Docs.of(signature, true),
                                source: signature.sources?.[0],
                                inheritedFrom: getInheritedFrom(signature),
                            })
                        } else if (child.flags.isStatic) {
                            staticMembers.addDeclaration(signature)
                        } else {
                            members.addDeclaration(signature)
                        }
                    }
                } else if (child.flags.isStatic) {
                    staticMembers.addDeclaration(child)
                } else {
                    members.addDeclaration(child)
                }
            }
            const indexSignatures = getSignatureDeclarations(
                named,
                ref.indexSignatures,
                ref.id,
                'Index Signatures',
                'Index',
            )
            const callSignatures = getSignatureDeclarations(
                named,
                ref.signatures,
                ref.id,
                'Call Signatures',
                'Call',
                this.options,
            )
            const container: ContainerDeclaration = {
                ...declaration,
                kind,
                members: members.getAll({ depth: 2, text: 'Members' }),
                staticMembers: staticMembers.getAll({ depth: 2, text: 'Static Members' }),
                indexSignatures,
                callSignatures,
                constructors: constructors.declarations.length > 0 ? constructors : undefined,
            }
            named.declarations.push(container)
            return container
        }
        if (
            ref.isDeclaration() &&
            kind === 'Property' &&
            ref.type?.type === 'reflection' &&
            ref.comment?.hasModifier('@interface')
        ) {
            const children = ref.type.declaration.children
            if (
                children &&
                children.length > 0 &&
                ref.type.declaration.getAllSignatures().length === 0
            ) {
                let hasConstructor = false
                const members = new NamedMap('member', named, this.depth + 1, this.options)
                for (const child of children) {
                    const signatures = child.getAllSignatures()
                    if (signatures.length > 0) {
                        for (const signature of signatures) {
                            if (signature.kind === ReflectionKind.ConstructorSignature) {
                                hasConstructor = true
                                break
                            }
                            members.addDeclaration(signature)
                        }
                    } else {
                        members.addDeclaration(child)
                    }
                }
                if (!hasConstructor) {
                    const container: ContainerDeclaration = {
                        ...declaration,
                        excerpt: Excerpt.ofProperty(ref, {
                            collapse: true,
                            comments: this.options.comments,
                        }),
                        kind: 'Interface',
                        members: members.getAll({ depth: 2, text: 'Members' }),
                        staticMembers: new NamedList({ depth: 2, text: 'Static Members' }),
                    }
                    named.declarations.push(container)
                    return container
                }
            }
        }

        named.declarations.push(declaration)
        return declaration
    }
    getAll(heading: { depth: number; slug?: string | false; text: string }) {
        const all = new NamedList(heading)
        this.map.forEach((named) => {
            if (named.declarations.length > 0) {
                all.push(named)
            }
        })
        return all
    }
    forEach(callback: (named: Named) => void) {
        this.map.forEach(callback)
    }
}

function getSignatureDeclarations(
    parent: Named,
    signatures: SignatureReflection[] | undefined,
    id: number,
    name: string,
    kind: Omit<DeclarationKind, 'Class' | 'Interface'>,
    options: { comments?: boolean } = {},
): Named | undefined {
    if (signatures && signatures.length > 0) {
        const declarations: Declaration[] = []
        for (const signature of signatures) {
            if (signature.inheritedFrom && !signature.inheritedFrom.reflection) {
                continue
            }
            declarations.push({
                parent,
                id: signature.id,
                heading: { depth: 5, slug: false, text: 'Signature:' },
                kind,
                excerpt: Excerpt.of(signature, { space: 4, ...options }),
                docs: Docs.of(signature, true),
                source: signature.sources?.[0],
                inheritedFrom: getInheritedFrom(signature),
            })
        }
        return {
            name,
            parent,
            id,
            kind: 'member',
            declarations,
            heading: {
                depth: 3,
            },
            headings: [],
        }
    }
}

class FileNameSlugger {
    private map = new Map<string, number>()

    slug(filename: string) {
        const slugged = filename
            .split('/')
            .filter((part) => part.length > 0)
            .map((part) => slug(part))
            .join('/')
        let i = this.map.get(slugged) ?? 0
        while (true) {
            const result = i > 0 ? slugged + '-' + i : slugged
            if (!this.map.has(result)) {
                this.map.set(slugged, i + 1)
                return result
            }
            i++
        }
    }
}

class EntryBuilder {
    private entry: EntryPoint
    private exports: NamedMap
    private built = false

    constructor(
        private name: string,
        id: string,
        private format: 'directory' | 'preserve' | 'file',
        private base: string,
        excerptComments: boolean | undefined,
        private slugger: FileNameSlugger,
        private release?: EntryPoint['release'],
    ) {
        this.entry = {
            name: this.name,
            heading: { depth: 1, slug: id },
            href: getEntryPathname(id, base, format),
            kind: 'entry',
            exports: new NamedList({ depth: 2, text: 'Exports' }),
            groups: [],
            declarations: [],
            headings: [],
            release,
        }
        this.exports = new NamedMap('export', this.entry, 0, { comments: excerptComments })
    }

    addDeclaration(ref: DeclarationReflection | SignatureReflection) {
        return this.exports.addDeclaration(ref)
    }

    build(reflection: DeclarationReflection): EntryPoint {
        if (this.built) {
            return this.entry
        }
        this.exports.forEach((named) => {
            // generate page path
            named.heading.slug = this.slugger.slug(this.entry.heading.slug + '/' + named.name)
            named.href = getEntryPathname(named.heading.slug, this.base, this.format)

            // show the declaration type if there are multiple types
            // eg Variable Signature and Type Signature
            const firstKind = named.declarations[0].kind
            for (const { kind } of named.declarations.slice(1)) {
                if (kind !== firstKind) {
                    for (const declaration of named.declarations) {
                        declaration.heading.text = declaration.kind + ' Signature'
                    }
                    break
                }
            }

            // the default export is documented on the entrypoint page
            if (named.name === 'default') {
                this.entry.declarations = named.declarations
                for (const declaration of named.declarations) {
                    declaration.parent = this.entry
                }
            } else {
                setAllHeadings(named)
                named.release = this.release
                this.entry.exports.push(named)
            }
        })
        if (reflection.comment) {
            const block = new DocsBlock(reflection.comment.summary)
            if (!block.isEmpty) {
                this.entry.docs = block
            }
        }
        this.entry.groups = getExportGroups(this.entry.exports)
        setAllHeadings(this.entry)

        this.built = true
        return this.entry
    }
}

function setAllHeadings(named: Named) {
    named.headings = []
    const headingSlugger = new Slugger()
    if (isEntry(named)) {
        addHeading(named, named.exports, headingSlugger)
        for (const group of named.groups) {
            addHeading(named, group, headingSlugger)
        }
    }
    for (const dec of named.declarations) {
        addHeading(named, dec, headingSlugger)
        if (isContainer(dec)) {
            addHeading(named, dec.constructors, headingSlugger)
            addHeading(named, dec.callSignatures, headingSlugger)
            addHeading(named, dec.indexSignatures, headingSlugger)
        }
        dec.docs?.visitBlocks((block) => addHeading(named, block, headingSlugger))
        if (isContainer(dec)) {
            addHeading(named, dec.staticMembers, headingSlugger)
            setMemberHeadings(named, dec.staticMembers, headingSlugger)
            addHeading(named, dec.members, headingSlugger)
            setMemberHeadings(named, dec.members, headingSlugger)
        }
    }
}

function setMemberHeadings(parent: Named, members: NamedList, slugger: Slugger) {
    for (const member of members) {
        addHeading(parent, member, slugger)
        for (const dec of member.declarations) {
            if (isContainer(dec)) {
                setMemberHeadings(parent, dec.members, slugger)
            }
        }
    }
}

function addHeading(
    parent: Named,
    child: Named | NamedList | Declaration | DocsBlock | ExportGroup | undefined,
    slugger: Slugger,
) {
    if (!child?.heading) return
    if (child instanceof NamedList && child.length === 0) return

    const heading = child.heading
    if ('name' in child) {
        heading.text ??= child.name
    } else {
        heading.text = child.heading.text
    }
    if (heading.slug !== false) {
        if (typeof heading.slug !== 'string') {
            heading.slug = slugger.slug(heading.text)
        }
        parent.headings.push({
            depth: heading.depth,
            slug: heading.slug,
            text: heading.text,
        })
        if ('name' in child && child.kind === 'member' && parent.href) {
            child.href = parent.href + '#' + heading.slug
        }
    }
}

export class LinkResolver {
    private namedMap = new Map<number, Named>()
    private resolvedMap = new Map<number | ReflectionSymbolIdString, string | undefined>()

    constructor(
        private entries: EntryPoint[],
        private resolveExternal?: (id: ReflectionSymbolId) => string | undefined,
    ) {
        for (const entry of this.entries) {
            this.add(entry)
            for (const exported of entry.exports) {
                this.add(exported)
            }
        }
    }

    private add(named: Named | undefined) {
        if (named === undefined) return

        if (typeof named.id === 'number') {
            this.namedMap.set(named.id, named)
        }
        this.addDeclarations(named.declarations)
    }
    private addDeclarations(declarations: Declaration[]) {
        for (const declaration of declarations) {
            if (declaration.id !== undefined) {
                this.namedMap.set(declaration.id, declaration.parent)
            }
            if (isContainer(declaration)) {
                this.add(declaration.constructors)
                this.add(declaration.callSignatures)
                this.add(declaration.indexSignatures)
                for (const member of declaration.staticMembers.concat(declaration.members)) {
                    this.add(member)
                }
            }
        }
    }

    resolve(id: number | ReflectionSymbolId): string | undefined {
        const key = typeof id === 'number' ? id : id.getStableKey()
        if (this.resolvedMap.has(key)) {
            return this.resolvedMap.get(key)
        }
        let resolved: string | undefined = undefined
        if (typeof id === 'number') {
            const named = this.namedMap.get(id)
            if (!named) {
                return undefined
            } else if (named.href) {
                resolved = named.href
            }
        } else if (typeof this.resolveExternal === 'function') {
            resolved = this.resolveExternal(id)
        }
        this.resolvedMap.set(key, resolved)
        return resolved
    }

    resolveAll() {
        for (const entry of this.entries) {
            entry.docs?.resolve(this)
            this.resolveDeclarations(entry.declarations)
            for (const exported of entry.exports) {
                this.resolveDeclarations(exported.declarations)
            }
        }
    }

    private resolveDeclarations(declarations: Declaration[] = []) {
        for (const declaration of declarations) {
            declaration.excerpt.resolve(this)
            declaration.docs.resolve(this)
            if (declaration.inheritedFrom) {
                declaration.inheritedFrom.href ??= this.resolve(declaration.inheritedFrom.id)
            }
            if (isContainer(declaration)) {
                this.resolveDeclarations(declaration.constructors?.declarations)
                this.resolveDeclarations(declaration.callSignatures?.declarations)
                this.resolveDeclarations(declaration.indexSignatures?.declarations)
                for (const member of declaration.staticMembers.concat(declaration.members)) {
                    this.resolveDeclarations(member?.declarations)
                }
            }
        }
    }
}

export async function getExports(
    entryPoints: string[],
    tsconfig?: string,
    format: 'directory' | 'preserve' | 'file' = 'directory',
    base = '/',
    excerptComments = true,
    resolveLink?: (id: ReflectionSymbolId) => string | undefined,
    entryPath?: (entryName: string, packageName: string) => string | undefined,
    releaseInfo?: (
        packageVersion: string,
        packageName: string,
        entryName: string,
    ) => {
        name: string
        url?: string
    },
) {
    const app = await Application.bootstrap({
        entryPoints,
        tsconfig,
        sort: ['static-first', 'required-first', 'enum-value-ascending', 'source-order'],
        version: true,
        includeVersion: true,
        readme: 'none',
        alwaysCreateEntryPointModule: true,
        treatValidationWarningsAsErrors: true,
    })

    const project = await app.convert()

    if (!project) {
        throw new Error('unable to load project')
    }
    if (!project.children) {
        throw new Error(`project ${project.name} has no children`)
    }
    if (project.packageName === undefined) {
        throw new Error('failed to load package name')
    }
    if (project.packageVersion === undefined) {
        throw new Error('failed to load package version')
    }
    app.validate(project)
    if (app.logger.hasWarnings() || app.logger.hasErrors()) {
        throw new Error(
            `load/validation failed with ${app.logger.warningCount} warning(s) and ${app.logger.errorCount} error(s)`,
        )
    }

    const slugger = new FileNameSlugger()

    const modules: { path: string; fullName: string; id: string; module: DeclarationReflection }[] =
        []

    for (const module of project.children) {
        if (module.kind !== ReflectionKind.Module) {
            console.log(module.name, 'is not a module')
            continue
        }

        const name = module.name.replace(/^\/+/, '').replace(/\/+$/, '')
        const fullName = project.packageName + (name === 'index' ? '' : '/' + name)

        const sources = module.sources ?? []
        if (sources.length !== 1) {
            throw new Error(
                `expected module ${fullName} to have 1 source file, found ${sources.length}.`,
            )
        }
        const path = sources[0].fullFileName

        const id =
            entryPath?.(module.name, project.packageName) ??
            slugger.slug(name === 'index' ? '' : name)

        modules.push({ path, module, fullName, id })
    }

    const entries: EntryPoint[] = []

    for (const { module, fullName, id } of modules) {
        const entryBuilder = new EntryBuilder(
            fullName,
            id,
            format,
            base,
            excerptComments,
            slugger,
            releaseInfo?.(project.packageVersion, project.packageName, module.name),
        )

        if (!module.children) {
            throw new Error(`module ${fullName} has no children`)
        }
        for (const member of module.children) {
            switch (member.kind) {
                case ReflectionKind.Interface:
                case ReflectionKind.Class:
                case ReflectionKind.TypeAlias:
                case ReflectionKind.Variable: {
                    entryBuilder.addDeclaration(member)
                    break
                }
                case ReflectionKind.Function: {
                    for (const sig of member.signatures ?? []) {
                        entryBuilder.addDeclaration(sig)
                    }
                    break
                }
            }
        }

        entries.push(entryBuilder.build(module))
    }

    const resolver = new LinkResolver(entries, resolveLink)

    resolver.resolveAll()

    const files = new Set<string>()

    for (const named of entries.map((entry) => [entry, ...entry.exports]).flat()) {
        for (const declaration of named.declarations) {
            if (declaration.source) {
                files.add(declaration.source.fullFileName)
            }
        }
    }

    return { entries, files: [...files.values()] }
}
