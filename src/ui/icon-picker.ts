/**
 * "Change icon" dialog: Obsidian's Lucide icons and emojis, both searchable by name and keywords, the
 * user's uploaded images, and an optional icon color. Combines ideas of Folder Sty1es, Iconic and Iconize.
 */
import { App, Modal, Notice, setIcon } from 'obsidian'

import { colorToCss } from '@/style/colors'
import { chooseFiles, iconLabel, UploadError } from '@/style/custom-icons'
import {
	CUSTOM_PREFIX,
	EMOJI_PREFIX,
	getEmojiCatalog,
	getLucideCatalog,
	iconKind,
	matchesQuery,
	NO_ICON,
	normalize,
} from '@/style/icons'
import { createSwatchRow } from '@/ui/color-swatches'
import type FoldersUltimate from '@/plugin'
import type { IconValue } from '@/types'

const PAGE = 180

type Tab = 'icons' | 'emoji' | 'custom'

export interface IconPickerOptions {
	title: string
	current?: IconValue
	color?: string
	/** Show the icon color row (and pass the chosen color to `onChoose`). */
	withColor?: boolean
	/** Label of the "reset" button; hidden when not given. */
	resetLabel?: string
	allowNone?: boolean
	onChoose: (icon: IconValue | undefined, color: string | undefined) => void
}

export class IconPickerModal extends Modal {
	private tab: Tab
	private query = ''
	private limit = PAGE
	private color: string | undefined
	private gridEl!: HTMLElement
	private moreEl!: HTMLElement
	private searchEl!: HTMLInputElement
	private readonly tabEls = new Map<Tab, HTMLElement>()

	constructor(app: App, private readonly plugin: FoldersUltimate, private readonly options: IconPickerOptions) {
		super(app)
		this.color = options.color
		const kind = options.current ? iconKind(options.current) : 'lucide'
		this.tab = kind === 'emoji' ? 'emoji' : kind === 'custom' ? 'custom' : 'icons'
	}

	onOpen(): void {
		const { contentEl, modalEl } = this
		modalEl.addClass('fu-modal', 'fu-icon-modal')
		this.setTitle(this.options.title)

		const tabs = contentEl.createDiv({ cls: 'fu-tabs', attr: { role: 'tablist' } })
		for (const [tab, label] of [['icons', 'Icons'], ['emoji', 'Emoji'], ['custom', 'Your images']] as const) {
			const el = tabs.createEl('button', { cls: 'fu-tab', text: label, attr: { role: 'tab' } })
			el.addEventListener('click', () => this.showTab(tab))
			this.tabEls.set(tab, el)
		}

		this.searchEl = contentEl.createEl('input', {
			cls: 'fu-search',
			attr: { type: 'search', placeholder: 'Search by name or keyword…', spellcheck: 'false' },
		})
		this.searchEl.addEventListener('input', () => {
			this.query = this.searchEl.value.trim()
			this.limit = PAGE
			this.renderGrid()
		})
		this.searchEl.addEventListener('keydown', event => {
			if (event.key !== 'Enter') return
			const first = this.gridEl.querySelector<HTMLElement>('.fu-tile[data-value]')
			if (first) {
				event.preventDefault()
				first.click()
			}
		})

		this.gridEl = contentEl.createDiv({ cls: 'fu-icon-grid', attr: { role: 'listbox' } })
		this.moreEl = contentEl.createDiv({ cls: 'fu-more' })

		if (this.options.withColor) {
			const colorRow = contentEl.createDiv({ cls: 'fu-picker-color' })
			const label = colorRow.createDiv({ cls: 'fu-picker-color-label', text: 'Icon color' })
			createSwatchRow(colorRow, this.color, value => {
				this.color = value
				this.applyGridColor()
			}, { describe: text => label.setText(`Icon color: ${text}`) })
		}

		const footer = contentEl.createDiv({ cls: 'fu-modal-footer' })
		if (this.options.resetLabel) {
			footer.createEl('button', { text: this.options.resetLabel })
				.addEventListener('click', () => this.choose(undefined))
		}
		if (this.options.allowNone !== false) {
			footer.createEl('button', { text: 'No icon' }).addEventListener('click', () => this.choose(NO_ICON))
		}
		if (this.options.withColor && this.options.current) {
			footer.createEl('button', { text: 'Save color', cls: 'mod-cta' })
				.addEventListener('click', () => this.choose(this.options.current))
		}

		this.showTab(this.tab)
		this.applyGridColor()
		this.searchEl.focus()
	}

	onClose(): void {
		this.contentEl.empty()
	}

	private choose(icon: IconValue | undefined): void {
		this.close()
		this.options.onChoose(icon, this.color)
	}

	private applyGridColor(): void {
		this.gridEl.setCssProps({ '--fu-tile-color': this.color ? colorToCss(this.color) : '' })
	}

	private showTab(tab: Tab): void {
		this.tab = tab
		this.limit = PAGE
		for (const [id, el] of this.tabEls) {
			el.toggleClass('is-active', id === tab)
			el.setAttribute('aria-selected', String(id === tab))
		}
		this.renderGrid()
	}

	private renderGrid(): void {
		this.gridEl.empty()
		this.moreEl.empty()
		if (this.tab === 'custom') this.renderCustom()
		else this.renderCatalog(this.tab === 'emoji')
	}

	private renderCatalog(emoji: boolean): void {
		const catalog = emoji ? getEmojiCatalog() : getLucideCatalog()
		const found = this.query ? catalog.filter(entry => matchesQuery(entry.search, this.query)) : catalog

		for (const entry of found.slice(0, this.limit)) {
			const tile = this.tile(entry.value, entry.name)
			if (emoji) {
				tile.addClass('is-emoji')
				tile.setText(entry.value.slice(EMOJI_PREFIX.length))
			} else {
				setIcon(tile, entry.value)
			}
		}

		if (!found.length) {
			this.moreEl.setText('No icons match your search.')
		} else if (found.length > this.limit) {
			this.moreEl.createEl('button', { text: `Show more (${found.length - this.limit} left)` })
				.addEventListener('click', () => {
					this.limit += PAGE
					this.renderGrid()
				})
		}
	}

	private renderCustom(): void {
		const upload = this.gridEl.createEl('button', {
			cls: 'fu-tile is-upload',
			attr: { 'aria-label': 'Upload image' },
		})
		setIcon(upload, 'upload')
		upload.addEventListener('click', () => void this.upload())

		const icons = this.plugin.customIcons
		const names = icons.list().filter(name => matchesQuery(normalize(iconLabel(name)), this.query))
		for (const name of names) {
			const tile = this.tile(`${CUSTOM_PREFIX}${name}`, iconLabel(name))
			tile.addClass('is-image')
			tile.createEl('img', { attr: { src: icons.url(name), alt: '' } })
		}
		if (!icons.list().length) this.moreEl.setText('Upload SVG, PNG, WebP… images (max. 512 KB) as icons.')
		else if (!names.length) this.moreEl.setText('No images match your search.')
	}

	private tile(value: IconValue, label: string): HTMLElement {
		const selected = value === this.options.current
		const tile = this.gridEl.createEl('button', {
			cls: ['fu-tile', ...(selected ? ['is-selected'] : [])],
			attr: { 'data-value': value, 'aria-label': label, 'role': 'option', 'aria-selected': String(selected) },
		})
		tile.addEventListener('click', () => this.choose(value))
		return tile
	}

	private async upload(): Promise<void> {
		const files = await chooseFiles()
		if (!files.length) return
		const added = await uploadIcons(this.plugin, files)
		if (added.length === 1) this.choose(`${CUSTOM_PREFIX}${added[0]}`)
		else this.renderGrid()
	}
}

export async function uploadIcons(plugin: FoldersUltimate, files: File[]): Promise<string[]> {
	const added: string[] = []
	for (const file of files) {
		try {
			added.push(await plugin.customIcons.add(file))
		} catch (error) {
			new Notice(error instanceof UploadError ? error.message : `Could not save "${file.name}".`)
		}
	}
	return added
}

void `css
.fu-modal .modal-content {
	display: flex;
	flex-direction: column;
	gap: var(--size-4-3);
}

.fu-tabs {
	display: flex;
	gap: var(--size-4-1);
	padding: var(--size-2-1);
	border-radius: var(--radius-m);
	background-color: var(--background-modifier-hover);
}

.fu-modal .fu-tabs .fu-tab {
	flex: 1;
	box-shadow: none;
	background: transparent;
	color: var(--text-muted);

	&.is-active {
		background-color: var(--background-primary);
		color: var(--text-normal);
		box-shadow: var(--shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.1));
	}
}

.fu-search {
	width: 100%;
}

.fu-icon-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
	gap: var(--size-4-1);
	max-height: min(45vh, 380px);
	overflow-y: auto;
	padding: 2px;
}

.fu-modal .fu-icon-grid .fu-tile {
	display: flex;
	align-items: center;
	justify-content: center;
	aspect-ratio: 1;
	height: auto;
	padding: 0;
	border-radius: var(--radius-m);
	background-color: var(--background-secondary);
	box-shadow: none;
	color: var(--fu-tile-color, var(--text-normal));
	--icon-size: 20px;

	&:hover {
		background-color: var(--background-modifier-hover);
	}

	&.is-selected {
		box-shadow: 0 0 0 2px var(--interactive-accent);
	}

	&.is-emoji {
		font-size: 22px;
	}

	&.is-upload {
		border: 1px dashed var(--background-modifier-border);
		color: var(--text-muted);
	}

	img {
		width: 24px;
		height: 24px;
		object-fit: contain;
	}
}

.fu-more {
	display: flex;
	justify-content: center;
	color: var(--text-muted);
	font-size: var(--font-ui-small);

	&:empty {
		display: none;
	}
}

.fu-picker-color-label {
	font-size: var(--font-ui-small);
	color: var(--text-muted);
}

.fu-modal-footer {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	gap: var(--size-4-2);
}
`