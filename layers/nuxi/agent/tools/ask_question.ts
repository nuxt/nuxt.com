import { defineDynamic, defineWorkflowTool, toolOutput } from 'eve/tools'
import { z } from 'zod'
import { resolveContext } from '../lib/identity/context.js'

// eve's own `ask_question` only works as a static tool, so this is the same tool built on `ctx.ask()`
// and offered per surface. Slack shows the options as radio buttons, and an open question as a "Type your
// answer" button; to answer a choice their own way, people reply in the thread. `onAnswers` in
// `channels/slack.ts` checks who clicks. The web chat and Discord have no question UI yet, so they never
// see it. `cli` is `pnpm nuxi` and `eve eval`, which also answer questions.
const askQuestion = defineWorkflowTool({
  description: [
    'Ask the person one question and wait for the answer. Slack shows the options as buttons.',
    'Use it when you can\'t go on without their input and the answer is one of a few fixed choices, such as which repository, report only or also open a pull request, or which of two approaches.',
    'Don\'t use it for something your tools can find, to confirm a routine step, or for an open question such as a name or a time: ask that in your reply.',
    'Ask one question per call. Put the option you recommend first and end its label with "(Recommended)". Never add an "Other" option: the person can always reply in the thread with their own answer, which reaches you as a new message.',
    'If it stopped early because a new message arrived, answer that message. If it returns `unavailable`, no one can answer here: continue with your best judgment and say what you assumed.'
  ].join(' '),
  inputSchema: z.object({
    question: z.string().min(1).max(2000)
      .describe('The question, with the context needed to answer it.'),
    options: z.array(z.object({
      label: z.string().min(1).max(80).describe('1 to 5 words.'),
      description: z.string().min(1).max(200).describe('One short sentence on what choosing it means.')
    })).min(2).max(3).optional()
      .refine(options => !options || new Set(options.map(option => option.label)).size === options.length, 'Option labels must be unique.')
      .describe('Two or three mutually exclusive choices, recommended first. Omit for an open-ended question.')
  }),
  async execute({ question, options }, ctx) {
    'use workflow'
    const answer = await ctx.ask({
      prompt: question,
      display: options ? 'select' : 'text',
      // eve's Slack card shows no "Type your answer" button next to options, so there only open questions ask
      // for one. The CLI prompt takes a typed answer either way.
      allowFreeform: !options || resolveContext(ctx.session.auth.current).surface === 'cli',
      ...(options && { options: options.map(option => ({ id: option.label, ...option })) })
    })
    if (answer.status === 'answered') return { status: 'answered' as const, answer: answer.optionId ?? answer.text ?? '' }
    if (answer.status === 'cancelled') return { status: 'interrupted' as const }
    return { status: 'unavailable' as const }
  },
  toModelOutput: output => output.status === 'interrupted'
    ? toolOutput.text('Stopped early because a new message arrived.')
    : toolOutput.json(output)
})

export default defineDynamic((ctx) => {
  const surface = resolveContext(ctx.session.auth.current).surface
  return surface === 'slack' || surface === 'cli' ? askQuestion : null
})
