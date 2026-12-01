/* Prototype-wide configuration. Nothing else in the project hardcodes these values. */
const CONFIG = {
  version: '2026-12-01-final',
  analytics: {
    // Google Apps Script web app that writes to the research Google Sheet (see collect/collect.gs).
    // Leave empty to keep data in this browser's localStorage only.
    endpoint:
      'https://script.google.com/macros/s/AKfycbyJW9Q1-_41TVUymE1Jw7asrGstSY4jS_voi8jsi6E9vzm-1JUGkbi6yHwVzXY70HsZ/exec',
    storagePrefix: 'rq_',
  },
  research: {
    idleTimeoutMs: 15 * 60e3,
    maxAnswerReadMs: 300000,
    speechLang: 'en-IN',
    segments: [
      'My current way of tracking investments already gives me almost everything I need.',
      'I sometimes struggle to interpret my portfolio before making an investment decision.',
      'I frequently have questions that my current apps or tracker don’t answer clearly.',
      'I’m still figuring out what information actually matters when reviewing my investments.',
    ],
  },
};
