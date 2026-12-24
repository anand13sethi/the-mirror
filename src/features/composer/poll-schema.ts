/** The limits the database function `create_poll` enforces. Length counts characters, not bytes. */
export const POLL_QUESTION_MAX_LENGTH = 200
export const POLL_OPTION_MAX_LENGTH = 60
export const POLL_MIN_OPTIONS = 2
export const POLL_MAX_OPTIONS = 4

export type PollProblems = {
  question?: string
  /** One message per option that is too long, by position. */
  optionLengths: Record<number, string>
  /** A problem with the options as a set: too few, or two the same. */
  options?: string
}

export type CheckedPoll = { question: string; options: string[] }

const length = (value: string) => [...value].length

/**
 * Checks the form. Blank options are ignored, so a person can leave the third and fourth empty.
 * Returns the trimmed poll when it is fine, or what is wrong, by field.
 */
export function checkPoll(
  rawQuestion: string,
  rawOptions: string[],
): { poll: CheckedPoll; problems: null } | { poll: null; problems: PollProblems } {
  const question = rawQuestion.trim()
  const options = rawOptions.map((option) => option.trim())
  const filled = options.filter((option) => option !== '')
  const problems: PollProblems = { optionLengths: {} }

  if (question === '') problems.question = 'Write a question.'
  else if (length(question) > POLL_QUESTION_MAX_LENGTH) {
    problems.question = `Use ${POLL_QUESTION_MAX_LENGTH} characters or fewer.`
  }
  options.forEach((option, index) => {
    if (length(option) > POLL_OPTION_MAX_LENGTH) {
      problems.optionLengths[index] = `Use ${POLL_OPTION_MAX_LENGTH} characters or fewer.`
    }
  })
  if (filled.length < POLL_MIN_OPTIONS) {
    problems.options = `Add at least ${POLL_MIN_OPTIONS} options.`
  } else if (new Set(filled.map((option) => option.toLowerCase())).size !== filled.length) {
    problems.options = 'Each option needs to be different.'
  }

  const clean =
    problems.question === undefined &&
    problems.options === undefined &&
    Object.keys(problems.optionLengths).length === 0
  return clean ? { poll: { question, options: filled }, problems: null } : { poll: null, problems }
}
