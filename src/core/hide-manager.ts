import { globToRegex, initLog } from '@/utils'
import type FoldersUltimate from '@/plugin'

export class HideManager {
	private readonly log = initLog('HIDE MANAGER', '#3ddc84')
	private regexes: RegExp[] = []

	constructor(private readonly plugin: FoldersUltimate) {}

	// recompiles the patterns from settings; must be called whenever `hidePatterns` changes
	syncRegexes(): void {
		this.regexes = this.plugin.settings.hidePatterns
			.map(pattern => pattern.trim())
			.filter(Boolean)
			.map(glob => globToRegex(glob))
	}

	isHidden(path: string): boolean {
		return this.regexes.some(regex => regex.test(path))
	}
}