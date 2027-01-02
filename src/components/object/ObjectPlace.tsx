import { useI18n } from '../../i18n/context'
import { objectHref } from '../../lib/routes'
import { useObjectNames } from '../../object/names'
import { presetStill } from '../../render/stills'
import { isThing, SOLID_KIND, SOLIDS, type SolidKind } from '../../tools/object-3d/kinds'
import { HomeTile } from '../home/HomeTile'

const KINDS = Object.keys(SOLIDS) as SolidKind[]
const FAMILIES = [
  { id: 'things', kinds: KINDS.filter(isThing) },
  { id: 'metals', kinds: KINDS.filter((kind) => !isThing(kind)) },
] as const

/** The objects to choose from: each opens on a page of its own, where it is turned, dressed and saved. */
export function ObjectPlace({ heading: Heading }: { heading: 'h1' | 'h2' }) {
  const { t } = useI18n()
  const names = useObjectNames()
  const Group = Heading === 'h1' ? 'h2' : 'h3'
  return (
    <section className="home__section" aria-labelledby="home-object">
      <div className="home__heading">
        <Heading id="home-object">{t('object.title')}</Heading>
      </div>
      <div className="home__none">
        <p>{t('object.start')}</p>
      </div>
      {FAMILIES.map(({ id, kinds }) => (
        <section key={id} className="object-family" aria-labelledby={`home-object-${id}`}>
          <Group id={`home-object-${id}`}>{t(`object.family.${id}`)}</Group>
          <ul className="home__tiles home__tools">
            {kinds.map((kind) => {
              const picture = presetStill('object-3d', kind)
              return <HomeTile key={kind} href={objectHref(kind)} name={names.option(SOLID_KIND, kind)} picture={() => (picture ? <img src={picture} alt="" loading="lazy" draggable={false} /> : null)} />
            })}
          </ul>
        </section>
      ))}
    </section>
  )
}
