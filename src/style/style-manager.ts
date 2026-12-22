/**
 * Resolves the icon and colors of every explorer item and applies them to its row.
 *
 * Precedence, lowest first:
 *   defaults for all folders / files → file type colors → automatic folder colors (single, palette,
 *   gradient) → rules → colors passed down by a styled ancestor folder → the item's own style.
 *
 * Obsidian creates and recreates rows on its own (expanding folders, scrolling, renaming), so a
 * MutationObserver decorates every row that appears (the approach of Folder Sty1es). Each row keeps a
 * signature of what was drawn and is only touched again when that signature changes.
 */
import { debounce, TFolder } from 'obsidian'

import { colorToCss, gradientAt, mix } from '@/style/colors'
import { drawIcon, isUsableIcon, NO_ICON } from '@/style/icons'
import { KIND_COLORS, kindIcon, kindOf } from '@/style/kinds'
import { globToRegex, initLog } from '@/utils'
import type FoldersUltimate from '@/plugin'
import type { IconValue, ItemStyle, StyleRule, TextSize } from '@/types'

const TITLE_SELECTOR = '.nav-file-title, .nav-folder-title'
const CONTENT_SELECTOR = ':scope > .nav-file-title-content, :scope > .nav-folder-title-content'
// a snapshot taken on <body>: the row's own `--nav-item-color` is overridden, so it can't be used as base
const TEXT_BASE = 'var(--fu-nav-base, var(--text-muted))'
const ICON_BASE = 'var(--icon-color)'

export interface ResolvedStyle {
	icon: IconValue | null
	iconOpen: IconValue | null
	iconColor?: string
	textColor?: string
	background?: string
	backgroundHover?: string
	guide?: string
	bold?: boolean
	italic?: boolean
	size?: TextSize
}

const ROW_CLASSES = ['fu-text', 'fu-icon-colored', 'fu-bg', 'fu-bold', 'fu-italic', 'fu-small', 'fu-large']
const ROW_PROPS = ['--fu-text', '--fu-icon-color', '--fu-bg', '--fu-bg-hover']

export class StyleManager {
	private readonly log = initLog('STYLE MANAGER', '#ff66cc')
	private readonly observers = new Map<HTMLElement, MutationObserver>()
	/** Folder path → color (CSS) assigned by the automatic coloring. */
	private assigned = new Map<string, string>()
	private compiledRules: { rule: StyleRule, regex: RegExp }[] = []
	private active = false

	constructor(private readonly plugin: FoldersUltimate) {}

	private get appearance() {
		return this.plugin.settings.appearance
	}

	// ------------------------------------------------------------ lifecycle

	attach(containerEl: HTMLElement): void {
		this.active = true
		for (const [el, observer] of this.observers) {
			if (!el.isConnected) {
				observer.disconnect()
				this.observers.delete(el)
			}
		}
		if (this.observers.has(containerEl)) return

		const observer = new MutationObserver(records => this.onMutations(records))
		observer.observe(containerEl, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['data-path'],
		})
		this.observers.set(containerEl, observer)
		this.log('Attached to', containerEl)
		this.refresh()
	}

	detach(): void {
		this.active = false
		this.scheduleRefresh.cancel()
		for (const [el, observer] of this.observers) {
			observer.disconnect()
			el.querySelectorAll<HTMLElement>(TITLE_SELECTOR).forEach(title => this.clearRow(title))
		}
		this.observers.clear()
		document.body.removeClass('fu-hide-badges', 'fu-icons')
		document.body.style.removeProperty('--fu-icon-size')
		this.log('Detached')
	}

	/** Recomputes everything (after a settings change, a sort or a vault change). */
	refresh(): void {
		if (!this.active) return
		document.body.toggleClass('fu-hide-badges', this.appearance.hideFileExtensionBadge)
		document.body.toggleClass('fu-icons', this.appearance.showIcons)
		document.body.style.setProperty('--fu-icon-size', `${this.appearance.iconSize}px`)

		this.compiledRules = this.appearance.rules
			.filter(rule => rule.enabled && rule.pattern.trim())
			.map(rule => ({ rule, regex: globToRegex(rule.pattern.trim()) }))
		this.computeAssignedColors()
		for (const el of this.observers.keys()) this.renderWithin(el, true)
	}

	readonly scheduleRefresh = debounce(() => this.refresh(), 80, true)

	// ------------------------------------------------------------ automatic colors

	private computeAssignedColors(): void {
		this.assigned = new Map()
		const { colorMode, colorScope, palette } = this.appearance
		if (colorMode === 'off' || !palette.length) return

		const colorAt = (index: number, count: number): string => {
			switch (colorMode) {
				case 'single': return colorToCss(palette[0])
				case 'palette': return colorToCss(palette[index % palette.length])
				default: return gradientAt(palette, count <= 1 ? 0 : index / (count - 1))
			}
		}

		const assignChildren = (folder: TFolder) => {
			const folders = this.sortedVisibleSubfolders(folder)
			folders.forEach((child, index) => this.assigned.set(child.path, colorAt(index, folders.length)))
			if (colorScope === 'siblings') folders.forEach(assignChildren)
		}
		assignChildren(this.plugin.app.vault.getRoot())
	}

	/** Subfolders in the order the explorer shows them (custom order and pins included). */
	private sortedVisibleSubfolders(folder: TFolder): TFolder[] {
		let ordered: TFolder[]
		try {
			ordered = this.plugin.getExplorerView().getSortedFolderItems(folder)
				.map(item => item.file)
				.filter((file): file is TFolder => file instanceof TFolder)
		} catch {
			ordered = folder.children
				.filter((file): file is TFolder => file instanceof TFolder)
				.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
		}
		if (this.plugin.settings.showHidden) return ordered
		return ordered.filter(child => !this.plugin.orderManager.getItemSettings(child.path).isHidden
			&& !this.plugin.hideManager.isHidden(child.path))
	}

	// ------------------------------------------------------------ resolution

	resolve(path: string, isFolder: boolean): ResolvedStyle {
		const appearance = this.appearance
		const customIcons = this.plugin.customIcons
		const kind = kindOf(path, isFolder)
		const out: ResolvedStyle = { icon: null, iconOpen: null }

		// 1. icons and defaults
		if (appearance.showIcons) {
			if (isFolder) {
				out.icon = isUsableIcon(appearance.folderIcon, customIcons) ? appearance.folderIcon : 'folder'
				out.iconOpen = isUsableIcon(appearance.folderOpenIcon, customIcons)
					? appearance.folderOpenIcon
					: out.icon
			} else {
				const useFileIcon = kind === 'note' || !appearance.fileTypeIcons
				out.icon = useFileIcon && isUsableIcon(appearance.fileIcon, customIcons)
					? appearance.fileIcon
					: kindIcon(kind)
				if (appearance.fileTypeColors && KIND_COLORS[kind]) out.iconColor = colorToCss(KIND_COLORS[kind])
			}
			const defaultIconColor = isFolder ? appearance.folderIconColor : appearance.fileIconColor
			if (defaultIconColor) out.iconColor = colorToCss(defaultIconColor)
		}
		this.applyStyle(out, isFolder ? appearance.folderDefaults : appearance.fileDefaults, isFolder, 100)

		// 2. automatic folder colors
		this.applyAssignedColor(out, path, isFolder)

		// 3. rules: the first rule in the list has the highest priority, so apply them bottom-up
		for (let i = this.compiledRules.length - 1; i >= 0; i--) {
			const { rule, regex } = this.compiledRules[i]
			if (rule.target === 'files' && isFolder) continue
			if (rule.target === 'folders' && !isFolder) continue
			if (regex.test(path)) this.applyStyle(out, rule.style, isFolder, 100, true)
		}

		// 4. colors passed down by styled ancestors, from the outermost to the closest
		const ancestors = this.ancestorsOf(path)
		ancestors.forEach((ancestor, index) => {
			const style = this.plugin.settings.styles[ancestor] as ItemStyle | undefined
			if (!style?.inherit) return
			const distance = ancestors.length - index
			this.applyStyle(out, this.colorsOnly(style), isFolder, 100 - appearance.depthFade * distance)
		})

		// 5. the item's own style
		const own = this.plugin.settings.styles[path] as ItemStyle | undefined
		if (own) this.applyStyle(out, own, isFolder, 100, true)

		if (out.icon === NO_ICON) out.icon = null
		return out
	}

	private applyAssignedColor(out: ResolvedStyle, path: string, isFolder: boolean): void {
		if (!this.assigned.size) return
		const appearance = this.appearance

		let color = this.assigned.get(path)
		let distance = 0
		if (!color && appearance.inheritColors) {
			let current = path
			while (!color && current.includes('/')) {
				current = current.slice(0, current.lastIndexOf('/'))
				distance++
				color = this.assigned.get(current)
			}
		}
		if (!color) return

		// every nesting level below the colored folder fades the color by `depthFade` percent
		const fade = 100 - appearance.depthFade * distance
		if (fade <= 0) return
		if (appearance.colorText) out.textColor = mix(color, fade, TEXT_BASE)
		if (appearance.colorIcons) out.iconColor = mix(color, fade, ICON_BASE)
		if (isFolder && appearance.colorBackground) this.setBackground(out, mix(color, fade, 'transparent'))
		if (isFolder && appearance.colorGuides) out.guide = mix(color, Math.max(fade, 20) * 0.6, 'transparent')
	}

	private applyStyle(out: ResolvedStyle, style: ItemStyle, isFolder: boolean, fade: number, withIcon = false): void {
		if (fade <= 0) return
		if (withIcon && style.icon && isUsableIcon(style.icon, this.plugin.customIcons)) {
			out.icon = style.icon
			out.iconOpen = isFolder && style.iconOpen && isUsableIcon(style.iconOpen, this.plugin.customIcons)
				? style.iconOpen
				: style.icon
		}
		if (style.iconColor) out.iconColor = mix(colorToCss(style.iconColor), fade, ICON_BASE)
		if (style.textColor) out.textColor = mix(colorToCss(style.textColor), fade, TEXT_BASE)
		if (style.background) this.setBackground(out, mix(colorToCss(style.background), fade, 'transparent'))
		if (isFolder && style.inherit && (style.textColor ?? style.iconColor))
			out.guide = mix(colorToCss(style.textColor ?? style.iconColor!), 60, 'transparent')
		if (style.bold) out.bold = true
		if (style.italic) out.italic = true
		if (style.size) out.size = style.size
	}

	private setBackground(out: ResolvedStyle, color: string): void {
		const strength = this.appearance.backgroundStrength
		out.background = mix(color, strength)
		out.backgroundHover = mix(color, Math.min(100, strength * 1.8))
	}

	/** Only the colors of a style are passed down; icons and text formatting stay with the folder. */
	private colorsOnly(style: ItemStyle): ItemStyle {
		return { textColor: style.textColor, iconColor: style.iconColor }
	}

	private ancestorsOf(path: string): string[] {
		const parts = path.split('/')
		const ancestors: string[] = []
		for (let i = 1; i < parts.length; i++) ancestors.push(parts.slice(0, i).join('/'))
		return ancestors
	}

	// ------------------------------------------------------------ DOM

	private onMutations(records: MutationRecord[]): void {
		for (const record of records) {
			if (record.type === 'attributes') {
				const target = record.target as HTMLElement
				if (target.matches(TITLE_SELECTOR)) this.render(target, true)
				continue
			}
			record.addedNodes.forEach(node => {
				if (node.nodeType !== Node.ELEMENT_NODE) return
				const el = node as HTMLElement
				if (el.matches(TITLE_SELECTOR)) this.render(el)
				else if (!el.matches('.fu-icon, .fu-icon *')) this.renderWithin(el)
			})
		}
	}

	private renderWithin(root: Element, force = false): void {
		root.querySelectorAll<HTMLElement>(TITLE_SELECTOR).forEach(title => this.render(title, force))
	}

	private render(title: HTMLElement, force = false): void {
		const path = title.getAttribute('data-path')
		if (!path || path === '/') return
		const isFolder = title.classList.contains('nav-folder-title')
		const style = this.resolve(path, isFolder)

		const signature = JSON.stringify(style)
		if (!force && title.dataset.fuSig === signature) return
		title.dataset.fuSig = signature

		this.renderIcon(title, style, isFolder)

		const setProp = (cls: string | null, prop: string, value: string | undefined) => {
			if (value) title.style.setProperty(prop, value)
			else title.style.removeProperty(prop)
			if (cls) title.toggleClass(cls, Boolean(value))
		}
		setProp('fu-text', '--fu-text', style.textColor)
		setProp('fu-icon-colored', '--fu-icon-color', style.iconColor)
		setProp('fu-bg', '--fu-bg', style.background)
		setProp(null, '--fu-bg-hover', style.backgroundHover)
		title.toggleClass('fu-bold', Boolean(style.bold))
		title.toggleClass('fu-italic', Boolean(style.italic))
		title.toggleClass('fu-small', style.size === 'small')
		title.toggleClass('fu-large', style.size === 'large')

		const wrapper = title.parentElement
		if (isFolder && wrapper?.classList.contains('nav-folder')) {
			if (style.guide) wrapper.style.setProperty('--fu-guide', style.guide)
			else wrapper.style.removeProperty('--fu-guide')
			wrapper.toggleClass('fu-guide', Boolean(style.guide))
		}
	}

	private renderIcon(title: HTMLElement, style: ResolvedStyle, isFolder: boolean): void {
		let iconEl = title.querySelector<HTMLElement>(':scope > .fu-icon')
		if (!style.icon) {
			iconEl?.remove()
			return
		}
		if (!iconEl) {
			iconEl = createSpan({ cls: 'fu-icon', attr: { 'aria-hidden': 'true' } })
			title.insertBefore(iconEl, title.querySelector(CONTENT_SELECTOR))
		}

		const open = isFolder && style.iconOpen && style.iconOpen !== style.icon ? style.iconOpen : null
		const key = `${style.icon}|${open ?? ''}`
		if (iconEl.dataset.fuKey === key) return
		iconEl.dataset.fuKey = key
		iconEl.empty()

		if (open) {
			drawIcon(iconEl.createSpan({ cls: 'fu-closed' }), style.icon, this.plugin.customIcons)
			drawIcon(iconEl.createSpan({ cls: 'fu-open' }), open, this.plugin.customIcons)
		} else {
			drawIcon(iconEl.createSpan({ cls: 'fu-single' }), style.icon, this.plugin.customIcons)
		}
	}

	private clearRow(title: HTMLElement): void {
		title.querySelector(':scope > .fu-icon')?.remove()
		delete title.dataset.fuSig
		title.removeClass(...ROW_CLASSES)
		ROW_PROPS.forEach(prop => title.style.removeProperty(prop))
		const wrapper = title.parentElement
		wrapper?.removeClass('fu-guide')
		wrapper?.style.removeProperty('--fu-guide')
	}
}

void `css
.fu-icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: 0 0 auto;
	align-self: center;
	width: var(--fu-icon-size, 16px);
	height: var(--fu-icon-size, 16px);
	margin-inline-end: var(--size-4-1, 4px);
	color: var(--icon-color);
	--icon-size: var(--fu-icon-size, 16px);
	--icon-stroke: var(--icon-s-stroke-width, 2px);

	> span {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
	}

	svg {
		width: 100%;
		height: 100%;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		border-radius: 3px;
	}

	.is-emoji {
		font-size: calc(var(--fu-icon-size, 16px) * 0.9);
		line-height: 1;
	}
}

.nav-folder.is-collapsed > .nav-folder-title > .fu-icon > .fu-open,
.nav-folder:not(.is-collapsed) > .nav-folder-title > .fu-icon > .fu-closed {
	display: none;
}

.nav-files-container {
	.tree-item-self {
		transition: background-color 120ms ease;

		&.fu-icon-colored > .fu-icon {
			color: var(--fu-icon-color);
		}

		/* Obsidian's own variables are overridden, so its hover, active and selected rules keep the colors */
		&.fu-text {
			color: var(--fu-text);
			--nav-item-color: var(--fu-text);
			--nav-item-color-hover: var(--fu-text);
			--nav-item-color-active: var(--fu-text);
			--nav-item-color-selected: var(--fu-text);
			--nav-item-color-highlighted: var(--fu-text);
			--nav-collapse-icon-color: color-mix(in oklab, var(--fu-text) 70%, transparent);
			--nav-collapse-icon-color-collapsed: color-mix(in oklab, var(--fu-text) 70%, transparent);
		}

		&.fu-bg {
			background-color: var(--fu-bg);
			--nav-item-background-hover: var(--fu-bg-hover);
			--nav-item-background-active: var(--fu-bg-hover);
			--nav-item-background-selected: var(--fu-bg-hover);
		}

		&.fu-bold .tree-item-inner {
			font-weight: var(--font-semibold, 600);
		}

		&.fu-italic .tree-item-inner {
			font-style: italic;
		}

		&.fu-small {
			font-size: calc(var(--nav-item-size, var(--font-ui-small)) * 0.9);
		}

		&.fu-large {
			font-size: calc(var(--nav-item-size, var(--font-ui-small)) * 1.15);
		}
	}

	.nav-folder.fu-guide > .tree-item-children {
		--nav-indentation-guide-color: var(--fu-guide);
	}
}

body {
	--fu-nav-base: var(--nav-item-color);
}

body.fu-hide-badges .nav-files-container .nav-file-tag {
	display: none;
}
`