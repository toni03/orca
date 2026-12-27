import { describe, expect, it } from 'vitest'
import {
  issueRepoReviews,
  reviewUrlLabel,
  summarizeReviews,
  type AgentTeamReview
} from './agent-team-review-summary'

const review = (state: AgentTeamReview['state'], conflicting = false): AgentTeamReview => ({
  provider: 'gitlab',
  number: 1,
  url: 'https://gitlab.example.com/g/api/-/merge_requests/1',
  state,
  checks: 'success',
  ...(conflicting ? { conflicting: true } : {})
})

describe('the merge state of a grouped issue', () => {
  it('is merged only once every repo review is', () => {
    const status = {
      tracker: null,
      review: review('merged'),
      linkedReviews: [{ repoId: 'web', review: review('open', true) }]
    }
    const reviews = issueRepoReviews('api', status)
    expect(reviews.map((entry) => entry.repoId)).toEqual(['api', 'web'])
    expect(summarizeReviews(reviews)).toEqual({
      total: 2,
      merged: 1,
      allMerged: false
    })
    expect(summarizeReviews([{ repoId: 'api', review: review('merged') }]).allMerged).toBe(true)
    expect(summarizeReviews([]).allMerged).toBe(false)
  })

  it('names a review by its repo and number', () => {
    expect(reviewUrlLabel('https://gitlab.example.com/a/b/web/-/merge_requests/12')).toBe('web !12')
    expect(reviewUrlLabel('https://github.com/o/api/pull/7')).toBe('api #7')
  })
})
