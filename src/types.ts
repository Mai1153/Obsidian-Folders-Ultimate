export interface Settings {
	items: Record<string, ItemSettings>
	showHidden: boolean
	hidePatterns: string[]
	newItemPlacement: 'top' | 'bottom'
	copyPlacement: 'above' | 'below'
	persistOrderOnCreateDelete: boolean
	trackFileTimestamps: boolean
	showFolderSortIndicators: boolean
	defaultSortOrder: SortOrder
	debugMode: boolean
	/** Path → icon and style chosen for that single item. */
	styles: Record<string, ItemStyle>
	appearance: AppearanceSettings
}

export type ItemSettings = BaseItemSettings | FolderSettings
export interface BaseItemSettings {
	isPinned?: boolean
	isHidden?: boolean
	ctime?: number
	mtime?: number
}
export interface FolderSettings extends BaseItemSettings {
	customOrder?: string[]
	sortOrder?: FolderSortOrder
	foldersFirst?: boolean
}
export interface ResolvedFolderSettings extends FolderSettings {
	customOrder: string[]
	sortOrder: FolderSortOrder
}

export type FolderSortOrder = SortOrder | 'default'

export type SortOrder =
	| 'custom'
	| 'byNameAsc'
	| 'byNameDesc'
	| 'byCreatedTimeAsc'
	| 'byCreatedTimeDesc'
	| 'byModifiedTimeAsc'
	| 'byModifiedTimeDesc'

// ---------------------------------------------------------------- appearance

export type TextSize = 'small' | 'large'

/**
 * Icon value:
 * - a Lucide / Obsidian icon id, e.g. `folder-heart`
 * - `emoji:<emoji>`
 * - `custom:<file name>` for an uploaded image
 * - `none` to show no icon at all
 */
export type IconValue = string

export interface ItemStyle {
	icon?: IconValue
	/** Icon shown for an expanded folder; falls back to `icon`. */
	iconOpen?: IconValue
	iconColor?: string
	textColor?: string
	background?: string
	bold?: boolean
	italic?: boolean
	size?: TextSize
	/** Folders only: the colors of this folder are passed down to its contents. */
	inherit?: boolean
}

export type ColorMode = 'off' | 'single' | 'palette' | 'gradient'
export type ColorScope = 'root' | 'siblings'
export type RuleTarget = 'all' | 'files' | 'folders'

export interface StyleRule {
	id: string
	enabled: boolean
	name: string
	/** Gitignore-style glob, the same syntax as the hide patterns. */
	pattern: string
	target: RuleTarget
	style: ItemStyle
}

export interface AppearanceSettings {
	// icons
	showIcons: boolean
	folderIcon: IconValue
	folderOpenIcon: IconValue
	fileIcon: IconValue
	fileTypeIcons: boolean
	fileTypeColors: boolean
	folderIconColor: string
	fileIconColor: string
	iconSize: number
	hideFileExtensionBadge: boolean

	// defaults for every folder / file
	folderDefaults: ItemStyle
	fileDefaults: ItemStyle

	// automatic coloring of folders
	colorMode: ColorMode
	palette: string[]
	colorScope: ColorScope
	colorText: boolean
	colorIcons: boolean
	colorBackground: boolean
	colorGuides: boolean
	/** Pass the automatic colors down to subfolders and notes (with `depthFade`). */
	inheritColors: boolean
	/** Per nesting level, how much (in %) a passed-down color fades toward the normal color. */
	depthFade: number
	/** Strength (in %) of background colors. */
	backgroundStrength: number

	rules: StyleRule[]
}