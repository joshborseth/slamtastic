/** Styles that make the browser go through the whole page in the middle of a match. */
import { expect, test } from 'bun:test'
import { Glob } from 'bun'

/** Whatever these say is handed down to everything inside. */
const INHERITED = /(?:^|;)\s*(?:cursor|visibility|color|font[\w-]*|letter-spacing|line-height|text-(?:align|transform|shadow)|pointer-events|white-space|--[\w-]+)\s*:/
test('what changes on the body during a match is handed down to nothing, and no rule asks what the body holds', async () => {
  const wrong: string[] = []; let rules = 0
  for (const f of new Glob('client/*.css').scanSync('.')) {
    const css = (await Bun.file(f).text()).replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [, all, says] of css.matchAll(/([^{}]+)\{([^{}]*)/g)) for (const one of all.split(/,(?![^(]*\))/).map(s => s.trim())) {
      rules++; if (/(?:^|\s)(?:html|body|:root):has\(/.test(one) || /:has\([^{]*\)\s*[~+]/.test(one)) wrong.push(`${f}: ${one}`)
      // The body in a state of its own: a match is on, somebody watches, the line is gone.
      if (!one.includes('::') && /^(?:body)?(?:[.[:][\w-]+[^\s>~+]*)+$/.test(one) && /playing|watching|offline/.test(one) && INHERITED.test(says)) wrong.push(`${f}: ${one} { ${says.trim()} }`)
    }
  }
  expect(rules).toBeGreaterThan(800); expect(wrong).toEqual([])
})
