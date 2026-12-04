import { http, HttpResponse } from 'msw'
import type {
  Option,
  Question,
  Survey,
  SurveyListItem,
  Version,
  VersionDiff,
} from '@/features/surveys/types'
import { API_URL } from './handlers'

// In-memory fake of the surveys API (docs/api-examples.json shapes).
// Call `resetSurveysDb()` + `server.use(...surveyHandlers())` in a test.

const yesNo = (p: string) => [
  { id: `${p}_yes`, label: 'Yes' },
  { id: `${p}_no`, label: 'No' },
]

export function nabardQuestions(firstId: number): Question[] {
  return [
    {
      id: firstId,
      position: 1,
      text: 'Have you been exposed to any financial awareness sessions in the past 3 years?',
      type: 'single_choice',
      required: true,
      options: yesNo('q1'),
      condition: null,
      help_text: null,
      section: 'Financial awareness',
      correct_option_id: null,
    },
    {
      id: firstId + 1,
      position: 2,
      text: 'Who organized the financial awareness sessions?',
      type: 'multi_choice',
      required: true,
      options: [
        { id: 'q2_ngo', label: 'NGOs' },
        { id: 'q2_bank', label: 'Banks / co-ops / MFIs' },
      ],
      condition: { question_id: firstId, operator: 'equals', option_id: 'q1_yes' },
      help_text: null,
      section: 'Financial awareness',
      correct_option_id: null,
    },
    {
      id: firstId + 2,
      position: 3,
      text: 'High inflation means that the cost of living is increasing rapidly.',
      type: 'single_choice',
      required: true,
      options: [
        { id: 'q3_true', label: 'True' },
        { id: 'q3_false', label: 'False' },
      ],
      condition: null,
      help_text: null,
      section: 'Knowledge',
      correct_option_id: 'q3_true',
    },
  ]
}

/** An open-ended question (answer stored as `{text}`); never a rule parent. */
export function openTextQuestion(id: number, position = 1): Question {
  return {
    id,
    position,
    text: 'What would help you manage money better?',
    type: 'open_text',
    required: false,
    options: [],
    condition: null,
    help_text: null,
    section: 'Feedback',
    correct_option_id: null,
  }
}

type Db = { surveys: Survey[]; versions: Version[]; nextId: number }
export let db: Db

export function resetSurveysDb() {
  const t = '2026-11-20T06:30:00Z'
  db = {
    nextId: 100,
    versions: [
      // Survey 1: published v1 + draft v2
      { id: 1, survey_id: 1, version_number: 1, version_name: 'v1.0 – initial', status: 'published', published_at: t, created_at: t, questions: nabardQuestions(1) },
      { id: 2, survey_id: 1, version_number: 2, version_name: null, status: 'draft', published_at: null, created_at: t, questions: nabardQuestions(11) },
      // Survey 2: published only
      { id: 3, survey_id: 2, version_number: 1, version_name: 'v1.0 – initial', status: 'published', published_at: t, created_at: t, questions: nabardQuestions(21) },
    ],
    surveys: [
      { id: 1, code: 'SRV-NAB1', title: 'NABARD – Financial Knowledge (Section XIII)', description: 'Section XIII.', intro_script: 'Namaste.', status: 'active', created_at: t, assigned_surveyor_ids: [2, 3, 4], versions: [] },
      { id: 2, code: 'SRV-PMF2', title: 'PMFBY Crop Insurance Awareness', description: null, intro_script: null, status: 'closed', created_at: t, assigned_surveyor_ids: [], versions: [] },
      { id: 3, code: 'SRV-SHG3', title: 'SHG Credit Linkage Baseline', description: null, intro_script: null, status: 'draft', created_at: t, assigned_surveyor_ids: [], versions: [] },
    ],
  }
  db.versions.push({ id: 4, survey_id: 3, version_number: 1, version_name: null, status: 'draft', published_at: null, created_at: t, questions: [] })
}
resetSurveysDb()

const summary = (v: Version) => {
  const { questions, ...rest } = v
  return { ...rest, question_count: questions.length, response_count: v.status === 'published' ? 248 : 0 }
}
const surveyOut = (s: Survey): Survey => ({
  ...s,
  versions: db.versions.filter((v) => v.survey_id === s.id).map(summary),
})
const listItem = (s: Survey): SurveyListItem => {
  const vs = db.versions.filter((v) => v.survey_id === s.id)
  const latest = vs.at(-1)!
  return {
    id: s.id,
    code: s.code,
    title: s.title,
    status: s.status,
    latest_version: { id: latest.id, version_number: latest.version_number, version_name: latest.version_name, status: latest.status },
    has_draft: vs.some((v) => v.status === 'draft'),
    response_count: vs.some((v) => v.status === 'published') ? 248 : 0,
    created_at: s.created_at,
  }
}
const notFound = () => HttpResponse.json({ detail: 'Not found' }, { status: 404 })

export const surveyHandlers = () => [
  http.get(`${API_URL}/surveys`, () => HttpResponse.json(db.surveys.map(listItem))),

  http.post(`${API_URL}/surveys`, async ({ request }) => {
    const body = (await request.json()) as Partial<Survey>
    const id = db.nextId++
    const s: Survey = {
      id, code: `SRV-N${id}`, title: body.title!, description: body.description ?? null,
      intro_script: body.intro_script ?? null, status: 'draft', created_at: '2026-11-30T10:00:00Z',
      assigned_surveyor_ids: [], versions: [],
    }
    db.surveys.push(s)
    db.versions.push({ id: db.nextId++, survey_id: id, version_number: 1, version_name: null, status: 'draft', published_at: null, created_at: s.created_at, questions: [] })
    return HttpResponse.json(surveyOut(s), { status: 201 })
  }),

  http.get(`${API_URL}/surveys/:id`, ({ params }) => {
    const s = db.surveys.find((x) => x.id === Number(params.id))
    return s ? HttpResponse.json(surveyOut(s)) : notFound()
  }),

  http.patch(`${API_URL}/surveys/:id`, async ({ params, request }) => {
    const s = db.surveys.find((x) => x.id === Number(params.id))
    if (!s) return notFound()
    Object.assign(s, await request.json())
    return HttpResponse.json(surveyOut(s))
  }),

  http.post(`${API_URL}/surveys/:id/versions`, ({ params }) => {
    const sid = Number(params.id)
    const vs = db.versions.filter((v) => v.survey_id === sid)
    const pub = vs.filter((v) => v.status === 'published').at(-1)
    const v: Version = {
      id: db.nextId++, survey_id: sid, version_number: vs.length + 1, version_name: null,
      status: 'draft', published_at: null, created_at: '2026-11-30T10:00:00Z',
      questions: structuredClone(pub?.questions ?? []),
    }
    db.versions.push(v)
    return HttpResponse.json(v, { status: 201 })
  }),

  http.get(`${API_URL}/versions/:id`, ({ params }) => {
    const v = db.versions.find((x) => x.id === Number(params.id))
    return v ? HttpResponse.json(v) : notFound()
  }),

  // X6: draft vs latest published, by position. Fake hints: 64% for conditional, else 100%.
  http.get(`${API_URL}/versions/:id/diff`, ({ params }) => {
    const v = db.versions.find((x) => x.id === Number(params.id))
    if (!v) return notFound()
    if (v.status !== 'draft') return HttpResponse.json({ detail: 'Version is not a draft' }, { status: 409 })
    const base = db.versions.filter((x) => x.survey_id === v.survey_id && x.status === 'published').at(-1)
    const old = new Map((base?.questions ?? []).map((q, i) => [i + 1, q]))
    const changes: VersionDiff['changes'] = []
    v.questions.forEach((d, i) => {
      const pos = i + 1
      const o = old.get(pos)
      const entry = { position: pos, question_id: d.id, question_text: d.text, fields: [] as string[], added_options: [] as Option[], removed_options: [] as Option[] }
      if (!o) {
        changes.push({ ...entry, change: 'added' })
        return
      }
      const oldIds = new Set(o.options.map((x) => x.id))
      const added = d.options.filter((x) => !oldIds.has(x.id))
      if (d.text !== o.text || d.type !== o.type || d.required !== o.required) {
        changes.push({ ...entry, change: 'edited', fields: ['text'] })
      } else if (added.length) {
        changes.push({ ...entry, change: 'options_added', fields: ['options'], added_options: added })
      }
    })
    for (const [pos, o] of old) {
      if (pos > v.questions.length) {
        changes.push({ position: pos, change: 'removed', question_id: null, question_text: o.text, fields: [], added_options: [], removed_options: [] })
      }
    }
    const count = (c: string) => changes.filter((x) => x.change === c).length
    const body: VersionDiff = {
      draft_version_id: v.id,
      base_version: base ? { id: base.id, version_name: base.version_name } : null,
      summary: { added: count('added'), edited: count('edited'), removed: count('removed'), options_added: count('options_added'), options_removed: 0 },
      changes,
      hints: base
        ? v.questions
            .map((d, i) => ({ d, o: old.get(i + 1) }))
            .filter(({ o }) => o)
            .map(({ d, o }) => {
              const n_asked = o!.condition ? 159 : 248
              return { position: d.position, question_id: d.id, asked_pct: Math.round((n_asked * 1000) / 248) / 10, n_asked, n_total: 248 }
            })
        : [],
    }
    return HttpResponse.json(body)
  }),

  http.put(`${API_URL}/versions/:id/questions`, async ({ params, request }) => {
    const v = db.versions.find((x) => x.id === Number(params.id))
    if (!v) return notFound()
    if (v.status === 'published') {
      return HttpResponse.json({ detail: 'Published versions cannot be edited' }, { status: 409 })
    }
    const { questions } = (await request.json()) as { questions: Question[] }
    const idMap = new Map<number, number>()
    for (const q of questions) {
      if (q.id < 0) idMap.set(q.id, db.nextId++)
    }
    v.questions = questions.map((q, i) => ({
      ...q,
      id: idMap.get(q.id) ?? q.id,
      position: i + 1,
      condition: q.condition
        ? { ...q.condition, question_id: idMap.get(q.condition.question_id) ?? q.condition.question_id }
        : null,
    }))
    return HttpResponse.json(v)
  }),

  http.post(`${API_URL}/versions/:id/publish`, async ({ params, request }) => {
    const v = db.versions.find((x) => x.id === Number(params.id))
    if (!v) return notFound()
    const { version_name } = (await request.json()) as { version_name: string }
    Object.assign(v, { status: 'published', version_name, published_at: '2026-11-30T11:00:00Z' })
    return HttpResponse.json(v)
  }),
]
