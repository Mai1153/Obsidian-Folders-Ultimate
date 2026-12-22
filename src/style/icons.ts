/**
 * Icon values, the searchable icon catalogs, and drawing an icon into an element.
 *
 * The keyword lists come from Iconic by Holo (MIT No Attribution).
 */
import { getIconIds, setIcon } from 'obsidian'

import { iconExists } from '@/style/kinds'
import EMOJIS from '../../res/emojis.json'
import LUCIDE_KEYWORDS from '../../res/lucide-keywords.json'
import type { CustomIcons } from '@/style/custom-icons'
import type { IconValue } from '@/types'

export const NO_ICON = 'none'
export const EMOJI_PREFIX = 'emoji:'
export const CUSTOM_PREFIX = 'custom:'

export type IconKind = 'lucide' | 'emoji' | 'custom' | 'none'

export function iconKind(value: IconValue): IconKind {
	if (value === NO_ICON) return 'none'
	if (value.startsWith(EMOJI_PREFIX)) return 'emoji'
	if (value.startsWith(CUSTOM_PREFIX)) return 'custom'
	return 'lucide'
}

/** Whether the icon can be drawn right now (an uploaded file may be gone, an id may not exist). */
export function isUsableIcon(value: IconValue | undefined, customIcons: CustomIcons): value is IconValue {
	if (!value) return false
	switch (iconKind(value)) {
		case 'none': return true
		case 'emoji': return value.length > EMOJI_PREFIX.length
		case 'custom': return customIcons.has(value.slice(CUSTOM_PREFIX.length))
		case 'lucide': return iconExists(value)
	}
}

/** Draws `value` into `el`, replacing what was there. */
export function drawIcon(el: HTMLElement, value: IconValue, customIcons: CustomIcons): void {
	el.empty()
	el.removeClass('is-emoji', 'is-image')
	switch (iconKind(value)) {
		case 'none': return
		case 'emoji':
			el.addClass('is-emoji')
			el.setText(value.slice(EMOJI_PREFIX.length))
			return
		case 'custom':
			el.addClass('is-image')
			el.createEl('img', {
				attr: { src: customIcons.url(value.slice(CUSTOM_PREFIX.length)), alt: '', draggable: 'false' },
			})
			return
		case 'lucide':
			setIcon(el, value)
	}
}

export interface CatalogEntry {
	value: IconValue
	name: string
	search: string
}

export const normalize = (text: string): string =>
	text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

let lucideCatalog: CatalogEntry[] | null = null
let emojiCatalog: CatalogEntry[] | null = null

/** Every icon that ships with Obsidian, without duplicates (`lucide-folder` and `folder` are the same). */
export function getLucideCatalog(): CatalogEntry[] {
	if (lucideCatalog) return lucideCatalog
	const keywords = new Map(LUCIDE_KEYWORDS as [string, string[]][])
	const byName = new Map<string, CatalogEntry>()
	for (const id of getIconIds()) {
		const short = id.replace(/^lucide-/, '')
		if (byName.has(short) && !id.startsWith('lucide-')) continue
		const name = short.replace(/-/g, ' ')
		const extra = keywords.get(short)?.join(' ') ?? ''
		byName.set(short, { value: short, name, search: normalize(`${name} ${extra}`) })
	}
	lucideCatalog = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
	return lucideCatalog
}

export function getEmojiCatalog(): CatalogEntry[] {
	if (emojiCatalog) return emojiCatalog
	emojiCatalog = (EMOJIS as [string, [string, string[]]][]).map(([emoji, [name, words]]) => ({
		value: EMOJI_PREFIX + emoji,
		name,
		search: normalize(`${name} ${words.join(' ')}`),
	}))
	return emojiCatalog
}

/** Every whitespace-separated term of `query` must appear in `search`. */
export const matchesQuery = (search: string, query: string): boolean =>
	normalize(query).split(/\s+/).filter(Boolean).every(term => search.includes(term))