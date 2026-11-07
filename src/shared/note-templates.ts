import type { NoteTemplate } from './api-types'

export const DEFAULT_TEMPLATE_ID = 'general'

export const BUILT_IN_TEMPLATES: NoteTemplate[] = [
  {
    id: 'general',
    name: 'General',
    instructions: 'Write notes for a general meeting.',
    sections: [
      {
        title: 'Summary',
        format: 'paragraph',
        description: '3–6 sentences covering the purpose, main discussion points, and outcome.'
      },
      {
        title: 'Decisions',
        format: 'bullets',
        description: 'Things the group explicitly resolved or concluded. Distinct from tasks.'
      },
      {
        title: 'Action Items',
        format: 'tasks',
        description: 'Concrete work to be done by a specific person or the team.'
      }
    ],
    builtIn: true
  },
  {
    id: 'one-on-one',
    name: '1:1',
    instructions: 'Write notes for a one-on-one conversation between a manager and a report.',
    sections: [
      { title: 'Wins', format: 'bullets', description: 'Accomplishments and good news mentioned.' },
      {
        title: 'Blockers',
        format: 'bullets',
        description: 'Obstacles, risks, or frustrations raised.'
      },
      {
        title: 'Feedback',
        format: 'bullets',
        description: 'Feedback given or received by either person.'
      },
      {
        title: 'Action Items',
        format: 'tasks',
        description: 'Follow-ups either person committed to.'
      }
    ],
    builtIn: true
  },
  {
    id: 'standup',
    name: 'Standup',
    instructions: 'Write notes for a team standup. Attribute updates to the person who gave them.',
    sections: [
      { title: 'Yesterday', format: 'bullets', description: 'What people reported finishing.' },
      { title: 'Today', format: 'bullets', description: 'What people plan to work on.' },
      {
        title: 'Blockers',
        format: 'bullets',
        description: 'Anything blocking progress and who raised it.'
      }
    ],
    builtIn: true
  },
  {
    id: 'sales-call',
    name: 'Sales call',
    instructions: 'Write notes for a sales or customer discovery call.',
    sections: [
      {
        title: 'Customer Needs',
        format: 'bullets',
        description: 'Problems, goals, and requirements the customer described.'
      },
      {
        title: 'Objections',
        format: 'bullets',
        description: 'Concerns or pushback the customer raised.'
      },
      {
        title: 'Pricing Discussed',
        format: 'paragraph',
        description: 'Any pricing, budget, or packaging that was mentioned.'
      },
      {
        title: 'Next Steps',
        format: 'tasks',
        description: 'Agreed follow-ups with owners and dates if stated.'
      }
    ],
    builtIn: true
  },
  {
    id: 'interview',
    name: 'Interview',
    instructions: 'Write notes for a candidate interview. Stay factual; do not editorialize.',
    sections: [
      {
        title: 'Candidate Background',
        format: 'paragraph',
        description: 'Relevant experience and context the candidate shared.'
      },
      {
        title: 'Strengths',
        format: 'bullets',
        description: 'Strengths demonstrated, with supporting examples from the conversation.'
      },
      {
        title: 'Concerns',
        format: 'bullets',
        description: 'Gaps or concerns that came up, with supporting examples.'
      },
      {
        title: 'Recommendation',
        format: 'paragraph',
        description: 'The interviewer’s stated recommendation, only if one was voiced.'
      }
    ],
    builtIn: true
  },
  {
    id: 'lecture',
    name: 'Lecture',
    instructions: 'Write study notes for a lecture or talk.',
    sections: [
      {
        title: 'Key Concepts',
        format: 'bullets',
        description: 'The main ideas and terms introduced.'
      },
      {
        title: 'Details',
        format: 'paragraph',
        description: 'Important explanations, examples, and context.'
      },
      {
        title: 'Questions to Review',
        format: 'bullets',
        description: 'Questions raised or worth reviewing later.'
      }
    ],
    builtIn: true
  }
]
