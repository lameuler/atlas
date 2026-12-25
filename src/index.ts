import { rehypeHeadingIds } from '@astrojs/markdown-remark'
import { unified } from '@astrojs/markdown-remark'
import sitemap from '@astrojs/sitemap'
import svelte from '@astrojs/svelte'
import virtual from '@rollup/plugin-virtual'
import type { AstroConfig, AstroIntegration, RehypePlugins } from 'astro'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'
import { ReflectionSymbolId } from 'typedoc'

import { getExports } from './model/processor.js'
import pagefind from './pagefind.js'
import { rehypeAside, rehypeLinks } from './plugins.js'
import previews from './previews.js'
import type { Group, Page } from './sidebar.js'
import { codeAutolink, common, copyButton } from './transformers.js'
import { makeIcon } from './util.js'

export interface AtlasOptions {
    name: string
    github?: string
    badge?: string
    sidebar?: Group[]
    reference?: {
        sidebarName?: string
        base?: string
        entries: string[]
        tsconfig?: string
        excerptComments?: boolean
        resolveLink?: (id: ReflectionSymbolId) => string | undefined
        entryPath?: (entryName: string, packageName: string) => string | undefined
        releaseInfo?: (
            packageVersion: string,
            packageName: string,
            entryName: string,
        ) => {
            name: string
            url?: string
        }
    }
}

const linkIcon = makeIcon([
    'M9 15l6 -6',
    'M11 6l.463 -.536a5 5 0 0 1 7.071 7.072l-.534 .464',
    'M13 18l-.397 .534a5.068 5.068 0 0 1 -7.127 0a4.972 4.972 0 0 1 0 -7.071l.524 -.463',
])

export default function atlas(options: AtlasOptions): AstroIntegration {
    const base = (options.reference?.base ?? 'reference').replace(/^\/+/, '').replace(/\/+$/, '')
    let referenceFiles: string[] = []
    let config: AstroConfig

    async function loadReferenceData() {
        if (!options.reference) return

        const { entries, files } = await getExports(
            options.reference.entries,
            options.reference.tsconfig,
            config.build.format,
            config.base + '/' + base,
            options.reference.excerptComments,
            options.reference.resolveLink,
            options.reference.entryPath,
            options.reference.releaseInfo,
        )
        globalThis.atlasReference = {
            pages: [],
        }
        referenceFiles = files

        for (const named of entries.map((entry) => [entry, ...entry.exports]).flat()) {
            const id = named.heading.slug
            if (typeof id === 'string' && named.href) {
                globalThis.atlasReference.pages.push({
                    id,
                    named,
                    href: named.href,
                })
            }
        }
        const group: Group = {
            name: options.reference.sidebarName ?? 'Reference',
            pages: globalThis.atlasReference.pages.map<Page>(({ named, href }) => ({
                label: named.name,
                page: href,
            })),
        }
        globalThis.atlasSidebar = [...(options.sidebar ?? []), group]
    }

    return {
        name: '@lameuler/atlas',
        hooks: {
            'astro:config:setup': async ({ injectRoute, updateConfig, config: astroConfig }) => {
                injectRoute({
                    pattern: '[...slug]',
                    entrypoint: '@lameuler/atlas/pages/entry.astro',
                })
                injectRoute({
                    pattern: '404',
                    entrypoint: '@lameuler/atlas/pages/404.astro',
                })
                config = astroConfig
                if (!astroConfig.site?.startsWith('https')) {
                    config = updateConfig({
                        site: (astroConfig.site ?? 'https://ler.quest').replace(/^http:/, 'https:'),
                    })
                }
                globalThis.atlasSidebar = options.sidebar ?? []
                if (options.reference) {
                    injectRoute({
                        pattern: `${base ? base + '/' : ''}[...id]`,
                        entrypoint: '@lameuler/atlas/pages/model.astro',
                    })
                    await loadReferenceData()
                }
                const updatedConfig = updateConfig({
                    build: {
                        assets: 'assets',
                    },
                    integrations: [svelte(), pagefind(), sitemap(), previews(options)],
                    markdown: {
                        shikiConfig: {
                            themes: {
                                light: 'github-light',
                                dark: 'github-dark',
                            },
                            defaultColor: false,
                            transformers: [codeAutolink, ...common, copyButton],
                        },
                    },
                })

                const rehypePlugins: RehypePlugins = [rehypeAside, [rehypeLinks, updatedConfig]]

                updateConfig({
                    vite: {
                        ssr: {
                            // manually declare this in case astro does not detect it as a astro component package (eg when using pnpm)
                            noExternal: ['@lameuler/ler-astro'],
                        },
                        plugins: [
                            virtual({
                                '@lameuler/atlas:virtual': `export const options = ${JSON.stringify(options)}; export const buildConfig = ${JSON.stringify(updatedConfig.build)}`,
                            }),
                        ],
                    },
                    // markdown config for astro to process md files
                    markdown: {
                        processor: unified({
                            rehypePlugins: [
                                ...rehypePlugins,
                                rehypeHeadingIds,
                                [rehypeAutolinkHeadings, { behavior: 'append', content: linkIcon }],
                            ],
                        }),
                    },
                })

                // markdown config for markdown from tsdoc comments
                globalThis.atlasAstroMarkdownOptions = {
                    rehypePlugins,
                    shikiConfig: updatedConfig.markdown.shikiConfig,
                }

                updateConfig({})
            },
            'astro:config:done': (options) => {
                config = options.config
            },
            'astro:server:setup': ({ server, logger }) => {
                server.watcher.add(referenceFiles)
                server.watcher.on('change', async (path) => {
                    if (referenceFiles.includes(path)) {
                        logger.info('reloading reference data...')
                        await loadReferenceData()
                        server.watcher.add(referenceFiles)
                    }
                })
            },
        },
    }
}
