import { useI18n } from '../../i18n/context'
import { KindTile, KindTiles } from '../../layout-editor/KindTiles'
import { MOCKUPS } from '../../mockup/kinds'
import { tileOf } from '../../mockup/tiles'
import { wordOf } from '../../mockup/words'

/** The kinds of mockup there are, by their pictures. */
export function MockupKinds({ value, onChange }: { value: string; onChange: (kind: string) => void }) {
  const { t } = useI18n()
  return (
    <KindTiles>
      {MOCKUPS.map(({ id }) => (
        <KindTile key={id} label={t(wordOf(id))} pressed={id === value} onPressedChange={() => onChange(id)} media={<img className="mockup-kind" src={tileOf(id)} alt="" />} />
      ))}
    </KindTiles>
  )
}
