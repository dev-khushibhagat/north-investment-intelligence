# Data model (Google Sheet tabs)

- **participants** (key `participantId`): name, phone, segment, segmentIndex, createdAt
- **sessions** (key `sessionId`): participantId, startedAt, endedAt, duration, completed, lastScreen, build
- **events** (append only): see events.md
- **feedback** (key `participantId`, updated in place as the participant types): useCases, useCaseOther, trust, trustWhy, wantedAnswer, needsBeforeUse, rating (likelihood to use before investing, 1–5), reason, questionsAsked, typedQuestions, updatedAt, submittedAt, final, build

`build` is `CONFIG.version`. Change it in `js/config.js` whenever you ship a new round so results can be compared.
