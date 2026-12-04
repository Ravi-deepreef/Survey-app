// Payloads copied from docs/api-examples.json (generated). Used by ResultsPage tests.
import { http, HttpResponse } from "msw"

const API_URL = "http://localhost:8000/api"

export const surveysFixture = [
  {
    "id": 1,
    "code": "SRV-NAB1",
    "title": "NABARD – Financial Knowledge (Section XIII)",
    "status": "active",
    "latest_version": {
      "id": 1,
      "version_number": 1,
      "version_name": "v1.0 – initial",
      "status": "published"
    },
    "has_draft": true,
    "response_count": 248,
    "created_at": "2026-11-19T11:05:00Z"
  }
]

export const surveyFixture = {
  "id": 1,
  "code": "SRV-NAB1",
  "title": "NABARD – Financial Knowledge (Section XIII)",
  "description": "Rural Financial Inclusion Survey, Section XIII: financial knowledge and credit in kind.",
  "intro_script": "Namaste. I am a surveyor working with NABARD. I will ask you a few short questions about financial awareness and loans. There are no right or wrong answers. It will take about 5 minutes.",
  "status": "active",
  "created_at": "2026-11-19T11:05:00Z",
  "assigned_surveyor_ids": [
    2,
    3,
    4
  ],
  "versions": [
    {
      "id": 1,
      "survey_id": 1,
      "version_number": 1,
      "version_name": "v1.0 – initial",
      "status": "published",
      "published_at": "2026-11-20T06:30:00Z",
      "created_at": "2026-11-19T11:05:00Z",
      "question_count": 8,
      "response_count": 248
    },
    {
      "id": 2,
      "survey_id": 1,
      "version_number": 2,
      "version_name": null,
      "status": "draft",
      "published_at": null,
      "created_at": "2026-11-30T09:15:00Z",
      "question_count": 9,
      "response_count": 0
    }
  ]
}

export const resultsFixture = {
  "survey_id": 1,
  "version_id": null,
  "filters": {
    "version_id": null,
    "from": null,
    "to": null,
    "surveyor_id": null
  },
  "kpis": {
    "total_responses": 248,
    "completion_rate": 94.7,
    "avg_duration_seconds": 412,
    "ai_captured_pct": 81.6,
    "surveyor_confirmations": 37,
    "deltas": {
      "total_responses": 32,
      "completion_rate": 1.8,
      "avg_duration_seconds": -24,
      "ai_captured_pct": 4.2,
      "surveyor_confirmations": -5
    }
  },
  "questions": [
    {
      "question_id": 1,
      "position": 1,
      "text": "Have you been exposed to any financial awareness sessions in the past 3 years?",
      "type": "single_choice",
      "section": "Financial awareness",
      "n_asked": 248,
      "n_total": 248,
      "condition": null,
      "options": [
        {
          "id": "q1_yes",
          "label": "Yes",
          "count": 159,
          "pct": 64.1
        },
        {
          "id": "q1_no",
          "label": "No",
          "count": 89,
          "pct": 35.9
        }
      ],
      "correct_option_id": null,
      "pct_correct": null
    },
    {
      "question_id": 2,
      "position": 2,
      "text": "Who organized the financial awareness sessions? (multiple answers allowed)",
      "type": "multi_choice",
      "section": "Financial awareness",
      "n_asked": 159,
      "n_total": 248,
      "condition": "Q1 = Yes",
      "options": [
        {
          "id": "q2_ngo",
          "label": "NGOs",
          "count": 71,
          "pct": 44.7
        },
        {
          "id": "q2_flc",
          "label": "Financial literacy centres",
          "count": 52,
          "pct": 32.7
        },
        {
          "id": "q2_bank",
          "label": "Banks / co-ops / MFIs",
          "count": 88,
          "pct": 55.3
        },
        {
          "id": "q2_govt",
          "label": "Government agencies",
          "count": 40,
          "pct": 25.2
        },
        {
          "id": "q2_school",
          "label": "School / College",
          "count": 12,
          "pct": 7.5
        },
        {
          "id": "q2_other",
          "label": "Any other",
          "count": 9,
          "pct": 5.7
        }
      ],
      "correct_option_id": null,
      "pct_correct": null
    },
    {
      "question_id": 3,
      "position": 3,
      "text": "An investment with a high return is likely to be high risk. True, false, or don't know?",
      "type": "single_choice",
      "section": "Knowledge",
      "n_asked": 248,
      "n_total": 248,
      "condition": null,
      "options": [
        {
          "id": "q3_true",
          "label": "True",
          "count": 142,
          "pct": 57.3
        },
        {
          "id": "q3_false",
          "label": "False",
          "count": 61,
          "pct": 24.6
        },
        {
          "id": "q3_dont_know",
          "label": "Don't know",
          "count": 45,
          "pct": 18.1
        }
      ],
      "correct_option_id": "q3_true",
      "pct_correct": 57.3
    },
    {
      "question_id": 4,
      "position": 4,
      "text": "High inflation means that the cost of living is increasing rapidly. True, false, or don't know?",
      "type": "single_choice",
      "section": "Knowledge",
      "n_asked": 248,
      "n_total": 248,
      "condition": null,
      "options": [
        {
          "id": "q4_true",
          "label": "True",
          "count": 171,
          "pct": 69
        },
        {
          "id": "q4_false",
          "label": "False",
          "count": 38,
          "pct": 15.3
        },
        {
          "id": "q4_dont_know",
          "label": "Don't know",
          "count": 39,
          "pct": 15.7
        }
      ],
      "correct_option_id": "q4_true",
      "pct_correct": 69
    },
    {
      "question_id": 5,
      "position": 5,
      "text": "Was any loan taken in kind (goods instead of cash) in the past year?",
      "type": "single_choice",
      "section": "Credit in kind",
      "n_asked": 248,
      "n_total": 248,
      "condition": null,
      "options": [
        {
          "id": "q5_yes",
          "label": "Yes",
          "count": 94,
          "pct": 37.9
        },
        {
          "id": "q5_no",
          "label": "No",
          "count": 154,
          "pct": 62.1
        }
      ],
      "correct_option_id": null,
      "pct_correct": null
    },
    {
      "question_id": 6,
      "position": 6,
      "text": "What was the nature of the loan in kind? (multiple answers allowed)",
      "type": "multi_choice",
      "section": "Credit in kind",
      "n_asked": 94,
      "n_total": 248,
      "condition": "Q5 = Yes",
      "options": [
        {
          "id": "q6_fertilizers",
          "label": "Fertilizers",
          "count": 61,
          "pct": 64.9
        },
        {
          "id": "q6_seeds",
          "label": "Seeds",
          "count": 48,
          "pct": 51.1
        },
        {
          "id": "q6_feed",
          "label": "Livestock feed",
          "count": 22,
          "pct": 23.4
        },
        {
          "id": "q6_equipment",
          "label": "Farm equipment",
          "count": 15,
          "pct": 16
        },
        {
          "id": "q6_other",
          "label": "Any other",
          "count": 6,
          "pct": 6.4
        }
      ],
      "correct_option_id": null,
      "pct_correct": null
    },
    {
      "question_id": 7,
      "position": 7,
      "text": "What was the amount (value) of the loan in kind?",
      "type": "single_choice",
      "section": "Credit in kind",
      "n_asked": 94,
      "n_total": 248,
      "condition": "Q5 = Yes",
      "options": [
        {
          "id": "q7_lt_10k",
          "label": "< ₹10k",
          "count": 31,
          "pct": 33
        },
        {
          "id": "q7_10k_50k",
          "label": "₹10k–50k",
          "count": 40,
          "pct": 42.6
        },
        {
          "id": "q7_50k_1l",
          "label": "₹50k–1L",
          "count": 17,
          "pct": 18.1
        },
        {
          "id": "q7_gt_1l",
          "label": "> ₹1L",
          "count": 6,
          "pct": 6.4
        }
      ],
      "correct_option_id": null,
      "pct_correct": null
    },
    {
      "question_id": 8,
      "position": 8,
      "text": "How is the loan in kind repaid?",
      "type": "single_choice",
      "section": "Credit in kind",
      "n_asked": 94,
      "n_total": 248,
      "condition": "Q5 = Yes",
      "options": [
        {
          "id": "q8_output_share",
          "label": "Share in output",
          "count": 28,
          "pct": 29.8
        },
        {
          "id": "q8_cash",
          "label": "Cash",
          "count": 51,
          "pct": 54.3
        },
        {
          "id": "q8_labour",
          "label": "Labour",
          "count": 11,
          "pct": 11.7
        },
        {
          "id": "q8_other",
          "label": "Any other",
          "count": 4,
          "pct": 4.3
        }
      ],
      "correct_option_id": null,
      "pct_correct": null
    },
    {
      "question_id": 9,
      "position": 9,
      "text": "What would help you manage money better?",
      "type": "open_text",
      "section": "Feedback",
      "n_asked": 2,
      "n_total": 248,
      "condition": null,
      "options": [],
      "correct_option_id": null,
      "pct_correct": null,
      "text_answers": [
        "A bank branch closer to the village",
        "Training on mobile banking"
      ]
    }
  ]
}

export const responsesFixture = {
  "items": [
    {
      "id": 249,
      "public_id": "R-0249",
      "respondent_name": "Ramesh Kumar",
      "respondent_mobile": "98•••••210",
      "surveyor": {
        "id": 2,
        "name": "Anita Sharma"
      },
      "version_id": 1,
      "version_name": "v1.0 – initial",
      "status": "submitted",
      "ai_pct": 80,
      "duration_seconds": 290,
      "started_at": "2026-11-30T10:30:12Z",
      "submitted_at": "2026-11-30T10:35:02Z"
    },
    {
      "id": 248,
      "public_id": "R-0248",
      "respondent_name": "Lakshmi Behera",
      "respondent_mobile": "94•••••118",
      "surveyor": {
        "id": 3,
        "name": "Rahul Verma"
      },
      "version_id": 1,
      "version_name": "v1.0 – initial",
      "status": "in_progress",
      "ai_pct": 100,
      "duration_seconds": null,
      "started_at": "2026-11-30T09:52:40Z",
      "submitted_at": null
    }
  ],
  "total": 262,
  "page": 1,
  "page_size": 25
}

export const responseDetailFixture = {
  "id": 249,
  "public_id": "R-0249",
  "survey_id": 1,
  "version_id": 1,
  "version_name": "v1.0 – initial",
  "surveyor": {
    "id": 2,
    "name": "Anita Sharma"
  },
  "respondent_name": "Ramesh Kumar",
  "respondent_mobile": "9876543210",
  "consent": true,
  "status": "in_progress",
  "ai_mode_used": true,
  "started_at": "2026-11-30T10:30:12Z",
  "submitted_at": null,
  "answers": [
    {
      "question_id": 1,
      "value": {
        "option_id": "q1_yes"
      },
      "source": "ai",
      "transcript": "yes, some NGO people came once",
      "confidence": 0.94,
      "attempts": 1,
      "updated_at": "2026-11-30T10:31:02Z"
    },
    {
      "question_id": 2,
      "value": {
        "option_ids": [
          "q2_ngo",
          "q2_bank"
        ]
      },
      "source": "ai",
      "transcript": "the NGO and the bank people",
      "confidence": 0.88,
      "attempts": 1,
      "updated_at": "2026-11-30T10:31:40Z"
    },
    {
      "question_id": 3,
      "value": {
        "option_id": "q3_true"
      },
      "source": "ai_confirmed",
      "transcript": "hmm... maybe, I think so",
      "confidence": 0.52,
      "attempts": 2,
      "updated_at": "2026-11-30T10:33:05Z"
    },
    {
      "question_id": 4,
      "value": {
        "option_id": "q4_true"
      },
      "source": "ai",
      "transcript": "true, prices go up fast",
      "confidence": 0.91,
      "attempts": 1,
      "updated_at": "2026-11-30T10:33:48Z"
    },
    {
      "question_id": 5,
      "value": {
        "option_id": "q5_no"
      },
      "source": "manual",
      "transcript": null,
      "confidence": null,
      "attempts": 0,
      "updated_at": "2026-11-30T10:34:20Z"
    }
  ]
}

export const resultsHandlers = [
  http.get(`${API_URL}/surveys`, () => HttpResponse.json(surveysFixture)),
  http.get(`${API_URL}/surveys/:id`, () => HttpResponse.json(surveyFixture)),
  http.get(`${API_URL}/surveys/:id/results`, () => HttpResponse.json(resultsFixture)),
  http.get(`${API_URL}/surveys/:id/responses`, () => HttpResponse.json(responsesFixture)),
  http.get(`${API_URL}/responses/:id`, () => HttpResponse.json(responseDetailFixture)),
]
