/**
 * Images uploaded by the user, stored in the plugin's `icons` folder (adapted from Folder Sty1es, MIT).
 * They stay out of the notes and are synced together with the config folder.
 */
import { App, normalizePath } from 'obsidian'

const EXTENSIONS = ['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'avif']
export const ACCEPT = EXTENSIONS.map(ext => `.${ext}`).join(',')
export const MAX_BYTES = 512 * 1024

const extensionOf = (name: string): string => {
	const dot = name.lastIndexOf('.')
	return dot < 0 ? '' : name.slice(dot + 1).toLowerCase()
}

export const isIconFile = (name: string): boolean => EXTENSIONS.includes(extensionOf(name))

function safeName(name: string): string {
	const ext = extensionOf(name)
	const base = name
		.slice(0, name.length - ext.length - 1)
		.replace(/[\\/:*?"<>|#^[\]]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
	return `${base || 'icon'}.${ext}`
}

/** Display name: no extension, dashes and underscores as spaces. */
export const iconLabel = (name: string): string =>
	name.slice(0, name.lastIndexOf('.')).replace(/[_-]+/g, ' ').trim() || name

export class UploadError extends Error {}

export class CustomIcons {
	private readonly names = new Set<string>()

	constructor(private readonly app: App, private readonly dir: string) {}

	async load(): Promise<void> {
		this.names.clear()
		const { adapter } = this.app.vault
		if (!(await adapter.exists(this.dir))) return
		const listing = await adapter.list(this.dir)
		for (const path of listing.files) {
			const name = path.slice(path.lastIndexOf('/') + 1)
			if (isIconFile(name)) this.names.add(name)
		}
	}

	has(name: string): boolean {
		return this.names.has(name)
	}

	list(): string[] {
		return [...this.names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
	}

	url(name: string): string {
		return this.app.vault.adapter.getResourcePath(this.pathOf(name))
	}

	async add(file: File): Promise<string> {
		if (!isIconFile(file.name))
			throw new UploadError(`"${file.name}" is not an image. Use SVG, PNG, JPG, WebP, GIF or AVIF.`)
		if (file.size > MAX_BYTES) throw new UploadError(`"${file.name}" is larger than 512 KB.`)

		const { adapter } = this.app.vault
		if (!(await adapter.exists(this.dir))) await adapter.mkdir(this.dir)

		const wanted = safeName(file.name)
		const ext = extensionOf(wanted)
		const base = wanted.slice(0, wanted.length - ext.length - 1)
		let name = wanted
		for (let n = 2; this.names.has(name) || (await adapter.exists(this.pathOf(name))); n++) {
			name = `${base} ${n}.${ext}`
		}

		await adapter.writeBinary(this.pathOf(name), await file.arrayBuffer())
		this.names.add(name)
		return name
	}

	async remove(name: string): Promise<void> {
		const path = this.pathOf(name)
		const { adapter } = this.app.vault
		if (await adapter.exists(path)) await adapter.remove(path)
		this.names.delete(name)
	}

	private pathOf(name: string): string {
		return normalizePath(`${this.dir}/${name}`)
	}
}

/** Opens the system file chooser. Resolves with `[]` when the user cancels. */
export function chooseFiles(): Promise<File[]> {
	return new Promise(resolve => {
		const input = createEl('input', { type: 'file', attr: { accept: ACCEPT, multiple: '' } })
		input.addEventListener('change', () => resolve(Array.from(input.files ?? [])))
		input.addEventListener('cancel', () => resolve([]))
		input.click()
	})
}