# Event catalogue

Every event is written by `logEvent()` in `js/analytics.js` as a row in the **events** tab:
`eventId, sessionId, participantId, timestamp, eventType, section, originalBubble, editedQuestion, timeFromDashboardOpen, metadata, build`.

| Event | When |
| --- | --- |
| Consent Accepted, Participant Registered, Landing Viewed | First screen submitted |
| Screen Viewed | Any screen change |
| Portfolio Opened, Dashboard Loaded | Workspace opened |
| Section Scrolled Into View | A card is at least half visible (once per card) |
| First Bubble Click, Time To First Interaction | First time a bubble or question is used |
| Bubble Clicked, Bubble Edited | A thought bubble is opened, or its text is edited |
| Question Submitted | A bubble or composer question is sent (`metadata.intent` says how it was matched) |
| Drawer Opened, Drawer Closed | The answer drawer |
| Answer Read | Time the drawer stayed open on one answer (hidden-tab time excluded, capped at 5 minutes) |
| Related Question Clicked | A follow-up chip |
| Section Interacted | A card is highlighted by an answer |
| Allocation Hover, Allocation Pinned, Goal Flipped, Goal Pinned | Exploring the donut and goal cards |
| Contextual Thought Shown | A hover-planted bubble appears |
| Portfolio Update Submitted, Portfolio Updated, Preview Applied, Preview Kept, Preview Undone, Update Undone, Update Not Supported | "Tell me what you did" and what-if previews |
| Voice Input Started, Voice Input Used | Microphone |
| Feedback Panel Opened, Feedback Panel Closed, Feedback Started, Finish Clicked, Feedback Submitted | Feedback form |
| Page Hidden, Page Returned, Browser Closed, Session Timeout | Tab visibility and session end |
| Custom Question Unanswered | A typed question the engine could not place. `metadata` holds what it understood (subject, ask, scenario, scores) |
