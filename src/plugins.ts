import { relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import type { AstroConfig } from 'astro'
import type { ElementContent, Root } from 'hast'
import { h } from 'hastscript'
import type { Plugin } from 'unified'
import { visit } from 'unist-util-visit'

import { ALERTS } from './common.js'
import { getId } from './content.js'
import { canonicalPathname, getEntryPathname } from './util.js'

export const rehypeAside: Plugin<[], Root> = () => {
    return (tree) => {
        visit(tree, 'element', (node) => {
            if (node.tagName === 'blockquote') {
                const p = node.children.find((child) => child.type === 'element')
                if (!p || p.tagName !== 'p') return

                const start = p.children[0]
                if (start.type !== 'text') return
                const match = start.value.match(/^\s*\[!([a-zA-Z]+)\]/)
                if (match) {
                    const type = match[1]
                    const alert = ALERTS[type.toUpperCase()]
                    if (alert) {
                        start.value = start.value.substring(match[0].length)
                        node.tagName = 'aside'
                        node.properties.class = type.toLowerCase()
                        const title: ElementContent[] = []
                        for (let i = p.children.length; i > 0; i--) {
                            const child = p.children.shift()
                            if (!child) break

                            if (child.type === 'text') {
                                const br = child.value.indexOf('\n')
                                if (br >= 0) {
                                    const titleEnd = child.value.substring(0, br)
                                    if (titleEnd.trim().length > 0) {
                                        title.push({
                                            ...child,
                                            value: titleEnd,
                                        })
                                    }
                                    const bodyStart = child.value.substring(br + 1)
                                    if (bodyStart.trim().length > 0) {
                                        p.children.unshift({
                                            ...child,
                                            value: bodyStart,
                                        })
                                    }
                                    break
                                }
                                if (child.value.trim().length === 0) {
                                    continue
                                }
                            }

                            title.push(child)
                        }

                        if (p.children.length === 0) {
                            node.children = node.children.filter((child) => child !== p)
                        }

                        if (title.length === 0) {
                            title.push({
                                type: 'text',
                                value: alert.title,
                            })
                        }

                        node.children.unshift(
                            h(
                                'div.title',
                                {},
                                h(
                                    'svg',
                                    { viewBox: '0 0 24 24', width: 20, height: 20, class: 'icon' },
                                    ...alert.icon.map((d) => h('path', { d })),
                                ),
                                h('div', {}, ...title),
                            ),
                        )
                    }
                }
            }
        })
    }
}

export const rehypeLinks: Plugin<[AstroConfig], Root> = (config) => {
    return async (tree, vfile) => {
        if (!vfile.path) return

        const promises: Promise<void>[] = []

        visit(tree, 'element', (node) => {
            if (node.tagName !== 'a' || typeof node.properties.href !== 'string') return

            const href = node.properties.href
            if (href.startsWith('#') || href.startsWith('/')) return

            const fileUrl = new URL(node.properties.href, pathToFileURL(vfile.path))
            if (fileUrl.protocol !== 'file:') return

            const filePath = fileURLToPath(fileUrl)

            promises.push(
                getId(filePath)
                    .then((id) => {
                        // treat url as refernce to entry
                        node.properties.href =
                            getEntryPathname(id, config.base, config.build.format) +
                            fileUrl.search +
                            fileUrl.hash
                    })
                    .catch(() => {
                        // treat url as just a normal relative url
                        const loaderBase = globalThis.atlasLoaderOptions?.base
                        if (!loaderBase) return
                        const contentDir =
                            typeof loaderBase === 'string' ? loaderBase : fileURLToPath(loaderBase)
                        const fileId = relative(contentDir, vfile.path)
                            .replaceAll(sep, '/')
                            .replace(/^(\.\.\/)+/, '')

                        const from = getEntryPathname(fileId, config.base, 'preserve')
                        const url = new URL(href, new URL(from, 'base://'))
                        node.properties.href =
                            canonicalPathname(url.pathname, config.build.format) +
                            url.search +
                            url.hash
                    }),
            )
        })

        await Promise.all(promises)
    }
}
