import {
	createParsedCommandLine,
	forEachEmbeddedCode,
} from '@vue/language-core'
import * as languageCore from '@vue/language-core'
import * as ts from './typescript-lite.js'
import compilerDom from '@vue/compiler-dom'
import { createParsedCommandLineByJson } from '@vue/language-core'
import { VueVirtualCode } from '@vue/language-core/lib/virtualCode/index.js'
import type { VolarLanguagePlugin } from '@golar/volar'
import { createRequire } from 'node:module'

// These are CommonJS modules with `__esModule` set, whose default import differs
// between runtimes (Node returns `module.exports`, Bun returns
// `module.exports.default`), so load them with `require` instead.
const require = createRequire(import.meta.url)
const PluginVueTsx: typeof import('@vue/language-core/lib/plugins/vue-tsx.js') = require('@vue/language-core/lib/plugins/vue-tsx.js')
const PluginFileVue: typeof import('@vue/language-core/lib/plugins/file-vue.js') = require('@vue/language-core/lib/plugins/file-vue.js')
const PluginVueScriptJs: typeof import('@vue/language-core/lib/plugins/vue-script-js.js') = require('@vue/language-core/lib/plugins/vue-script-js.js')
const PluginVueTemplateHtml: typeof import('@vue/language-core/lib/plugins/vue-template-html.js') = require('@vue/language-core/lib/plugins/vue-template-html.js')
const PluginVueStyleCSS: typeof import('@vue/language-core/lib/plugins/vue-style-css.js') = require('@vue/language-core/lib/plugins/vue-style-css.js')
const PluginFileMd: typeof import('@vue/language-core/lib/plugins/file-md.js') = require('@vue/language-core/lib/plugins/file-md.js')

const SUPPRESSED_DIAGNOSTIC_CODES = [2339, 2551, 2353, 2561, 6133] as const

class GolarVueVirtualCode extends VueVirtualCode {
	override get embeddedCodes() {
		const embeddedCodes = super.embeddedCodes
		const walk = (code: (typeof embeddedCodes)[number]) => {
			for (const m of code.mappings) {
				const data = m.data as {
					verification?: unknown
					__expectErrorOriginalVerification?: unknown
					__expectErrorMarker?: true
					__suppressedDiagnostics?: number[]
				}
				if (data.__expectErrorMarker) {
					data.__suppressedDiagnostics = [2578]
					continue
				}
				if (data.__suppressedDiagnostics != null) {
					continue
				}
				const verification =
					'__expectErrorOriginalVerification' in data
						? data.__expectErrorOriginalVerification
						: data.verification
				if (
					verification == null ||
					typeof verification !== 'object' ||
					!('shouldReport' in verification) ||
					typeof verification.shouldReport !== 'function'
				) {
					continue
				}

				const shouldReport = verification.shouldReport as (
					source: string | undefined,
					code: string | number,
				) => boolean
				const suppressed = SUPPRESSED_DIAGNOSTIC_CODES.filter(
					(code) => !shouldReport(undefined, code),
				)
				if (suppressed.length) {
					data.__suppressedDiagnostics = [...suppressed]
				}
			}
			for (const child of code.embeddedCodes ?? []) {
				walk(child)
			}
		}
		for (const code of embeddedCodes) {
			walk(code)
		}
		return embeddedCodes
	}
}

export function vueLanguagePlugin(
	cwd: string,
	configFileName: string | null,
): VolarLanguagePlugin {
	const { options: compilerOptions, vueOptions: vueCompilerOptions } =
		configFileName == null
			? createParsedCommandLineByJson(ts, ts.sys, cwd, {})
			: createParsedCommandLine(ts, ts.sys, configFileName)
	const plugins = [
		PluginVueTsx.default,
		PluginFileVue.default,
		PluginVueScriptJs.default,
		PluginVueTemplateHtml.default,
		PluginVueStyleCSS.default,
		PluginFileMd.default,
		...vueCompilerOptions.plugins,
	].flatMap((ctor) =>
		ctor({
			modules: {
				typescript: ts,
				'@vue/compiler-dom': compilerDom,
				'@vue/language-core': languageCore,
			},
			compilerOptions,
			vueCompilerOptions,
			config: {},
		}),
	)
	return {
		getLanguageId(scriptId) {
			for (const plugin of plugins) {
				const languageId = plugin.getLanguageId?.(scriptId)
				if (languageId) {
					return languageId
				}
			}
			return undefined
		},
		createVirtualCode(scriptId, languageId, snapshot) {
			return new GolarVueVirtualCode(
				scriptId,
				languageId,
				snapshot,
				vueCompilerOptions,
				plugins,
				ts,
			)
		},
		getVirtualCodeErrors(root) {
			return (root as VueVirtualCode)
				.vueSfc!.errors.filter((e) => 'code' in e)
				.map((e) => ({
					start: e.loc?.start.offset ?? 0,
					end: e.loc?.end.offset ?? 0,
					message: e.message,
				}))
		},
		typescript: {
			extraFileExtensions: [],
			getServiceScript(root) {
				for (const code of forEachEmbeddedCode(root)) {
					if (/script_(js|jsx|ts|tsx)/.test(code.id)) {
						const lang = code.id.slice('script_'.length)
						return {
							code,
							extension: '.' + lang,
							scriptKind:
								lang === 'js'
									? ts.ScriptKind.JS
									: lang === 'jsx'
										? ts.ScriptKind.JSX
										: lang === 'tsx'
											? ts.ScriptKind.TSX
											: ts.ScriptKind.TS,
						}
					}
				}
				return undefined
			},
		},
	}
}
