const CHARS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

export function addEntry({ title, group }: { title: string; group?: string }): string {
    let id = '_preview.'
    for (let i = 0; i < 10; i++) {
        id += CHARS[Math.round(Math.random() * CHARS.length)]
    }
    id += '.png'
    globalThis.atlasPreviews ??= []
    globalThis.atlasPreviews.push({ id, title, group })
    return id
}
