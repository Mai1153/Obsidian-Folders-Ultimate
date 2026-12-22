export const cn = (...cls: unknown[]) => cls.filter(Boolean).join(' ')

// deterministic key order, so moving an entry out of `items` and back doesn't churn `data.json`
// (`localeCompare` is avoided: the order must not depend on the device locale)
export const sortKeysDeep = <T>(value: T): T => {
	if (Array.isArray(value)) return value.map((item: unknown) => sortKeysDeep(item)) as T
	if (value === null || typeof value !== 'object') return value
	return Object.fromEntries(
		Object.entries(value as Record<string, unknown>)
			.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
			.map(([key, nested]) => [key, sortKeysDeep(nested)]),
	) as T
}

export const logger = { level: 'silent' as 'silent' | 'debug' }

export const initLog = (scope: string, color: string) => (...args: unknown[]) => {
	if (logger.level === 'silent') return
	// `window.` avoids the obsidianmd 'no-console' lint error
	return window.console.log(`%c${scope}`, buildStyles(color), ...args)
}

const buildStyles = (color: string) => `
	color: ${color};
	background: #1d2131;
	border: 1px solid ${color};
	border-radius: 10px;
	font-family: consolas, monospace;
	font-size: 10px;
	padding: 0px 4px;
`

// converts a gitignore-style glob into a regex matched against the full vault path
export function globToRegex(glob: string): RegExp {
	// a leading `/` anchors the pattern to the vault root
	const isRootAnchored = glob.startsWith('/')
	if (isRootAnchored) glob = glob.slice(1)

	let source = ''
	for (let i = 0; i < glob.length; i++) {
		const char = glob[i]
		if (char === '*') {
			if (glob[i + 1] === '*') {
				i++
				if (i === glob.length - 1) {
					// absorb a preceding `/` so `templates/**` matches the folder itself too
					if (source.endsWith('/')) source = source.slice(0, -1)
					source += '(?:|/.*)'
				} else if (glob[i + 1] === '/') {
					// `**/` matches zero or more whole path segments
					source += '(?:[^/]*/)*'
					i++
				} else {
					// `**` between segments matches zero or more whole segments
					source += '(?:[^/]*/)*'
				}
			} else {
				// `*` matches any characters except `/`
				source += '[^/]*'
			}
		} else if (char === '?') {
			source += '[^/]'
		} else if ('\\^$.|+()[]{}'.includes(char)) {
			source += `\\${char}`
		} else {
			source += char
		}
	}

	// gitignore semantics: a pattern containing `/` matches from the root, a pattern without
	// `/` matches the item name at any depth
	const containsSlash = glob.includes('/')
	return new RegExp(`^${isRootAnchored || containsSlash ? '' : '(?:[^/]*/)*'}${source}$`)
}