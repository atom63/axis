import { photoOf, mainGraphic, readFlow, reword, rewordInPlace, STAGES, withGraphic, withPaper, withPhoto, wordsOf } from '../../src/layout-editor/flow'
import { photoKey } from '../../src/layout-editor/photo'
import { readPage } from '../../src/layout-editor/storage'
import { mapPhotos, pagePhotos } from '../../src/page/photos'
import type { AxisPage, PageVersion } from '../../src/page/types'
import { addVersion, allVersions, openVersion, removeVersion, sameText, withVersions } from '../../src/page/versions'
import { assert, fc, holds, type Property } from './harness'

/* A page and its versions, and the steps they are read as. */

const photo = fc.constantFrom('sample:chair', 'sample:camera', 'sample:sneaker')
const graphic = fc.constantFrom(['photo-glyph', 'lamp-tone'], ['subject-mask', 'cutout'], ['image-stretch', undefined], ['glyph-fill', undefined])
const words = fc.constantFrom('末班船', 'LAST BOAT', '2026.12 · 码头')
const version = fc.record({ picture: fc.option(fc.record({ graphic, photo: fc.option(photo, { nil: undefined }) }), { nil: undefined }), words: fc.uniqueArray(words, { maxLength: 3 }), paper: fc.constantFrom(undefined, 'cotton' as const), at: fc.nat(3) }).map(({ picture, words, paper, at }): PageVersion => ({
  format: 'axis/2',
  elements: [
    ...(picture ? [{ id: 'main', tool: picture.graphic[0]!, ...(picture.graphic[1] ? { preset: picture.graphic[1] } : {}), ...(picture.photo && picture.graphic[0] !== 'glyph-fill' ? { inputs: { subject: { sample: picture.photo.slice(7) } } } : {}) }] : []),
    ...words.map((text, index) => ({ id: `t${index}`, text, frame: { x: 100, y: 100 + 200 * index + 10 * at, w: 800, h: 160 } })),
  ],
  ...(paper ? { paper: { kind: paper } } : {}),
}))
const pages = fc.record({ list: fc.array(version, { minLength: 1, maxLength: 5 }), open: fc.nat(), carried: fc.boolean() }).map(({ list, open, carried }) => {
  const at = open % list.length
  return { list, at, page: withVersions({ format: 'axis/2', elements: [], ...(carried ? { photos: { 'a.jpg': 'data:image/jpeg;base64,AAAA' } } : {}) }, list, at) }
})
const same = (a: unknown, b: unknown) => sameText(a) === sameText(b)

export const properties: Property[] = [
  {
    name: 'page versions: opening, adding and deleting one loses no other, keeps their order and the photos, and a single one leaves nothing behind',
    fix: 'no past bug: written with the versions a page keeps',
    check: () =>
      holds(fc.record({ made: pages, to: fc.nat(), extra: version }), 300, ({ made: { list, at, page }, to, extra }) => {
        const go = to % list.length
        assert(same(allVersions(page), { list, at }), 'the versions do not come back')
        const opened = openVersion(page, go)
        assert(same(allVersions(opened), { list, at: go }), 'opening one changed them')
        assert(same(openVersion(opened, at), page), 'the way back is another page')
        const more = allVersions(addVersion(page, extra))
        const there = list.some((one) => same(one, extra))
        assert(same(more.list, there ? list : [...list, extra]) && same(more.list[more.at], extra), 'the new one is not there, not open, or twice')
        const less = removeVersion(page, go)
        assert(same(allVersions(less).list, list.length < 2 ? list : list.toSpliced(go, 1)), 'deleting one took another')
        if (go !== at) assert(same(allVersions(less).list[allVersions(less).at], list[at]), 'deleting one opened another')
        for (const each of [opened, addVersion(page, extra), less]) assert(same(each.photos, page.photos), 'the photos are gone')
        assert(allVersions(less).list.length > 1 || !('versions' in less), 'a page with one version still says that it has versions')
        assert(readPage(page) === page, 'a sound page is not read as it is')
      }),
  },
  {
    name: 'page versions: a file whose versions are broken still opens, with the ones that can be drawn',
    fix: 'no past bug: a page file comes from anywhere',
    check: () =>
      holds(fc.record({ made: pages, broken: fc.constantFrom<unknown>(null, 3, {}, { elements: 'x' }, { format: 'axis/2', elements: [null] }, { format: 'axis/2', canvas: 'round', elements: [] }), place: fc.nat(), at: fc.constantFrom<unknown>(undefined, -1, 0.5, 99) }), 200, ({ made: { list, at, page }, broken, place, at: wrong }) => {
        const others = (page.versions?.others ?? []) as unknown[]
        const spot = place % (others.length + 1)
        const bad = { ...page, versions: { at: at + (spot < at ? 1 : 0), others: others.toSpliced(spot, 0, broken) } } as AxisPage
        const read = readPage(bad)
        assert(read && same(allVersions(read).list[allVersions(read).at], list[at]), 'the open version is not what opens')
        assert(allVersions(read).list.every((one) => list.some((good) => same(good, one))), 'a broken version stayed')
        const lost = { ...page, versions: { at: wrong, others } } as AxisPage
        assert(same(allVersions(readPage(lost)!).list, [list[at]]), 'versions with no place are kept')
        // What goes over the photos of a file must not fall over it either.
        mapPhotos(bad, (ref) => ref)
      }),
  },
  {
    name: 'page versions: a photo is found and renamed in every version',
    fix: 'no past bug: written with the versions a page keeps',
    check: () =>
      holds(pages, 200, ({ list, page }) => {
        assert(pagePhotos(page).length === list.flatMap((one) => pagePhotos(one)).length, 'a photo of another version was missed')
        const named = mapPhotos(page, () => ({ file: 'x.jpg' }))
        assert(allVersions(named).list.flatMap((one) => pagePhotos(one)).every((ref) => 'file' in ref && ref.file === 'x.jpg'), 'a photo kept its name')
        assert(mapPhotos(page, (ref) => ref) === page, 'a page nothing changed on is a new object')
      }),
  },
  {
    name: 'page flow: every version has one path to its own poster, and versions share a step exactly where they agree on it',
    fix: 'no past bug: written with the flow',
    check: () =>
      holds(pages, 200, ({ list, page }) => {
        const flow = readFlow(page)
        for (const index of list.keys()) {
          for (const stage of STAGES) assert(flow.nodes.filter((node) => node.stage === stage && node.versions.includes(index)).length <= 1, 'a version goes through one step twice')
          assert(flow.nodes.some(({ stage, versions }) => stage === 'finished' && same(versions, [index])), 'a version has no poster of its own')
        }
        const keys = new Set(flow.nodes.map(({ key }) => key))
        for (const { from, to, versions } of flow.wires) {
          assert(keys.has(from) && keys.has(to), 'a wire ends nowhere')
          assert(versions.every((index) => flow.nodes.filter(({ key }) => key === from || key === to).every((node) => node.versions.includes(index))), 'a wire joins steps of two versions')
        }
        const photoIn = (one: PageVersion) => {
          const main = mainGraphic(one)
          return main && photoOf(main)
        }
        for (const [a, one] of list.entries())
          for (const [b, other] of list.entries()) {
            const share = (stage: string) => flow.nodes.some((node) => node.stage === stage && node.versions.includes(a) && node.versions.includes(b))
            if (photoIn(one) && photoIn(other)) assert(share('picture') === same(photoIn(one), photoIn(other)), 'the photo step is wrong')
            assert(share('layout') === same({ ...one, paper: undefined }, { ...other, paper: undefined }), 'the layout step is wrong')
          }
      }),
  },
  {
    name: 'page flow: another tool keeps the photo, another photo the tool, and neither changes the words, the frames or the paper',
    fix: 'no past bug: written with the flow',
    check: () =>
      holds(fc.record({ one: version, to: graphic, key: photo }), 300, ({ one, to: [tool, preset], key }) => {
        const main = mainGraphic(one)
        if (!main) return
        const before = photoOf(main)
        const drawn = withGraphic(one, tool!, preset ?? 'none')
        const after = photoOf(mainGraphic(drawn)!)
        assert(mainGraphic(drawn)!.tool === tool, 'the tool is not the one asked for')
        if (before && after) assert(same(before.photo, after.photo), 'the photo changed with the tool')
        const shown = withPhoto(one, key)
        if (before) assert(photoKey(photoOf(mainGraphic(shown)!)!.photo) === key && mainGraphic(shown)!.tool === main.tool, 'the photo is not the one asked for')
        for (const next of [drawn, shown]) {
          assert(same(wordsOf(next), wordsOf(one)) && same(next.paper, one.paper), 'more than the picture changed')
          assert(same(next.elements.filter(({ id }) => id !== 'main'), one.elements.filter(({ id }) => id !== 'main')), 'another element changed')
        }
        assert(same({ ...withPaper(one, { kind: 'cotton' }), paper: undefined }, { ...one, paper: undefined }), 'the paper changed more than itself')
      }),
  },
  {
    name: 'page flow: new words go to the text they were written for, in every version, however it joins or breaks them, and move nothing',
    fix: 'the first version of the flow, before it was merged: words were looked up by what they said, so a short text was changed inside a longer one',
    check: () => {
      const said = fc.constantFrom('Boat', 'Last Boat Home', 'Pier 16', '16', '末班船', '船')
      const broken = (text: string, breaks: boolean) => (breaks ? text.replaceAll(' ', '\n') : text)
      return holds(fc.record({ texts: fc.array(said, { minLength: 1, maxLength: 4 }), next: fc.array(fc.constantFrom('Boat', 'Pier 16', '夜航', 'First Train'), { minLength: 4, maxLength: 4 }), changes: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }), breaks: fc.boolean(), split: fc.boolean() }), 500, ({ texts, next, changes, breaks, split }) => {
        const elements = texts.map((text, index) => ({ id: `t${index}`, text, frame: { x: 100, y: 100 + 200 * index, w: 800, h: 160 } }))
        const byHand: PageVersion = { format: 'axis/2', elements }
        const parts = ['title', 'subtitle', 'meta'] as const
        const arranged: PageVersion = {
          format: 'axis/2',
          elements: elements.map((element) => ({ ...element, id: `m${element.id}`, text: broken(element.text, breaks) })),
          layout: { ...Object.fromEntries(parts.flatMap((part, index) => (texts[index] ? [[part, texts[index]]] : []))), pick: 1, made: Object.fromEntries(texts.slice(0, 3).map((_, index) => [`mt${index}`, parts[index]])) },
        }
        const fields = wordsOf(byHand)
        const want = texts.map((text, index) => (changes[index] ? next[index] : text))
        const texted = (one: PageVersion | undefined) => one?.elements.map((element) => ('text' in element ? element.text.replaceAll('\n', ' ') : ''))
        const own = reword(byHand, fields, want)
        assert(same(texted(own?.version), want) && !own!.arrange, 'a text of the hand has other words')
        // Two texts that say the same cannot be told apart in another version.
        if (new Set(texts).size < texts.length) return
        const other = reword(arranged, fields, want)
        assert(other && same(parts.map((part) => other.version.layout![part]), parts.map((_, index) => want[index])), 'an arranged version has other words')
        // A title with a line for each word: a short text that a line says too is not looked for there.
        const lines = split ? texts[0].split(' ') : []
        if (lines.length > 1) {
          const [title, ...rest] = arranged.elements
          const stacked: PageVersion = { ...arranged, elements: [...lines.map((text, index) => ({ ...title, id: `line${index}`, text })), ...rest] as PageVersion['elements'], layout: { ...arranged.layout, made: { ...Object.fromEntries(lines.map((_, index) => [`line${index}`, 'title' as const])), ...Object.fromEntries(Object.entries(arranged.layout!.made!).slice(1)) } } }
          const now = rewordInPlace(stacked, fields, want)
          assert(want[0] === texts[0] ? same(texted(now), [...lines, ...want.slice(1)]) : !now, 'a line of the title took the words of another text')
        }
        const still = rewordInPlace(arranged, fields, want)
        assert(same(texted(still), want), 'the lines that stay have other words')
        assert(still!.elements.every((element, index) => same(element.frame, arranged.elements[index].frame)), 'a line moved')
      })
    },
  },
]
