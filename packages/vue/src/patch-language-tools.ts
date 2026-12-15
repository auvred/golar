import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import Module, { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

// Compile the patched source ourselves and seed `require.cache` with it, so
// that every later `require()` of this file gets the patched module.
// We can't rely on the CommonJS loader reading the file through
// `fs.readFileSync` (Bun's loader, for example, reads it natively).
function patchFile(filePath: string, patch: (src: string) => string) {
	const filename = require.resolve(filePath)
	assert.ok(
		require.cache[filename] == null,
		`Golar bug: File ${filePath} wasn't patched; most probably it has been already loaded`,
	)
	const src = patch(fs.readFileSync(filename, 'utf8'))

	const mod = new Module(filename) as Module & {
		_compile(content: string, filename: string): void
	}
	mod.filename = filename
	mod.paths = (
		Module as unknown as { _nodeModulePaths(dir: string): string[] }
	)._nodeModulePaths(path.dirname(filename))
	// cache it before compiling, like Node does, so circular requires resolve
	require.cache[filename] = mod
	try {
		mod._compile(src, filename)
	} catch (e) {
		delete require.cache[filename]
		throw e
	}
	mod.loaded = true
}

patchFile('@vue/language-core/lib/codegen/template/context.js', (src) => {
	src = replaceOrThrow(
		src,
		'function createTemplateCodegenContext()',
		() => `function createTemplateCodegenContext(options)`,
	)
	src = replaceOrThrow(
		src,
		'function resolveCodeFeatures',
		(s) => `${s}(...args) {
		const originalVerification = args[0]?.verification
		let features = _resolveCodeFeatures(...args)
		const data = stack.at(-1)
		if (data?.expectError != null) {
			features = {
				...features,
				__expectErrorOriginalVerification: originalVerification,
				__expectErrorCommentLoc: [
					(options?.template?.startTagEnd ?? 0) + data.expectError.node.loc.start.offset,
					(options?.template?.startTagEnd ?? 0) + data.expectError.node.loc.end.offset,
				],
			}
		}
		return features
	}

	function _resolveCodeFeatures`,
	)
	src = replaceOrThrow(
		src,
		/shouldReport: \(\) => (?:data|info)\.expectError\.token === 0,\n(\s*)},/,
		(s, indent) => `${s}\n${indent}__expectErrorMarker: true,`,
	)

	return src
})

patchFile('@vue/language-core/lib/codegen/template/index.js', (src) => {
	src = replaceOrThrow(
		src,
		'createTemplateCodegenContext)()',
		() => `createTemplateCodegenContext)(options)`,
	)

	return src
})

function replaceOrThrow(
	source: string,
	search: RegExp | string,
	replace: (substring: string, ...args: string[]) => string,
): string {
	const before = source
	source = source.replace(search, replace)
	const after = source
	if (after === before) {
		throw new Error('Golar bug: failed to replace: ' + search.toString())
	}
	return after
}
