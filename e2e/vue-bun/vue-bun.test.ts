import util from 'node:util'
import path from 'node:path'
import child_process from 'node:child_process'
import { describe, test, expect } from 'vitest'
import { SubprocessError } from 'nano-spawn'
import { runGolar } from '../utils.ts'

const hasBun =
	child_process.spawnSync('bun', ['--version'], { stdio: 'ignore' }).status ===
	0

async function runUnderNodeAndBun(cwd: string, args: string[]) {
	const [node, bun] = await Promise.all([
		runGolar({ cwd, args, runtime: 'node' }),
		runGolar({ cwd, args, runtime: 'bun' }),
	])
	const result = (res: typeof node) => ({
		exitCode: res instanceof SubprocessError ? res.exitCode : 0,
		output: util.stripVTControlCharacters(res.output),
	})
	expect(result(bun)).toStrictEqual(result(node))
	return result(node)
}

describe.skipIf(!hasBun)('vue under bun', () => {
	test('reports the same diagnostics as under node', async () => {
		const res = await runUnderNodeAndBun(
			path.join(import.meta.dirname, 'fixture'),
			['tsc', '--noEmit', '--pretty', 'false'],
		)

		expect(res.exitCode).toBe(2)
		expect(res.output).toMatchInlineSnapshot(`
			"Using config from ./golar.config.ts...
			expect-error.vue(11,2): error TS2578: Unused '@ts-expect-error' directive.
			undefined-variable.vue(2,10): error TS2339: Property 'notDefinedAnywhere' does not exist on type 'ComponentPublicInstance<{}, {}, {}, {}, {}, {}, {}, {}, false, ComponentOptionsBase<any, any, any, any, any, any, any, any, any, {}, {}, string, {}, {}, {}, string, ComponentProvideOptions>, ... 4 more ..., any>'.
			wrong-emit.vue(3,17): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
			wrong-emit.vue(7,33): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
			wrong-prop.vue(2,24): error TS2322: Type 'number' is not assignable to type 'string'."
		`)
	})

	test.for(['vue-expect-error', 'vue-v-model', 'vue-unknown-component'])(
		'%s fixture gives the same output under node and bun',
		async (fixture) => {
			await runUnderNodeAndBun(
				path.join(import.meta.dirname, '..', fixture, 'fixture'),
				['tsc', '--noEmit', '--pretty', 'false'],
			)
		},
	)
})
