import { photoPalettes } from '../image/palettes'
import { PALETTE_PARAMETER } from '../request'
import type { ToolDefinition } from '../types'
import * as rings from './ball'
import * as cone from './cone'
import * as flake from './flake'
import { FORM } from './form'

/* Words that go round, in one of three forms: rings out from behind a ball, the tiers of a cone, the arms of a snowflake. */

const FORMS = { rings, cone, flake }
const formOf = (parameters: ToolDefinition['presets'][number]['parameters']) => FORMS[parameters[FORM] as keyof typeof FORMS] ?? rings

export const typeRingsTool: ToolDefinition = {
  id: 'type-rings',
  name: '绕圈字 Type Around',
  description: '同一句话绕着球往外推、绕着锥体转，或者写在雪花的每条臂上，都能无缝循环。',
  engineVersion: 'type-rings@2',
  canvas: { width: 1600, height: 2000 },
  prepareFor: (parameters, loadAsset, inputs) => formOf(parameters).prepare?.(parameters, loadAsset, inputs),
  inputs: [
    { id: 'ring', kind: 'text', label: '字 Words', defaultValue: 'HO', minLength: 0, maxLength: 48 },
    { id: 'ball', form: 'rings', kind: 'text', label: '球上的字 On the ball', defaultValue: 'HO', minLength: 0, maxLength: 12 },
    { id: 'top', form: 'cone', kind: 'text', label: '顶上，* 是星 On top, * is a star', defaultValue: '*', minLength: 0, maxLength: 1 },
  ],
  parameters: [
    { id: FORM, kind: 'select', label: '形状 Form', hint: '锥体一个空格一层，最多八层。雪花从中心往外读，一条臂六个字以内最好。', options: Object.keys(FORMS), optionLabels: { rings: '球 Ball', cone: '锥体 Cone', flake: '雪花 Snowflake' }, defaultValue: 'rings' },
    ...rings.PARAMETERS,
    ...cone.PARAMETERS,
    ...flake.PARAMETERS,
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', options: photoPalettes.map((preset) => preset.id), optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])), defaultValue: 'ref-white-red' },
  ],
  palettes: photoPalettes,
  // One of each form first: the library shows three before the rest.
  presets: [0, 1, 2, 3].flatMap((i) => Object.values(FORMS).map(({ PRESETS }) => PRESETS[i])),
  seedless: true,
  ratios: ['4:5', '3:4', '1:1', '9:16', '16:9'],
  loopDefault: rings.LOOP,
  forms: { parameter: FORM, loops: { rings: rings.LOOP, cone: cone.LOOP, flake: flake.LOOP } },
  run: (request) => formOf(request.parameters).draw(request),
  summarize: (stats) => [...(stats.ringCount === undefined ? [] : [{ label: 'rings', value: String(stats.ringCount) }]), { label: 'glyphs', value: String(stats.glyphCount ?? 0) }],
}
