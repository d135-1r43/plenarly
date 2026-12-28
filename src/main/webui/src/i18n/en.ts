import type { Kind } from '../api';

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);

export const en = {
  language: { label: 'Language', auto: 'Automatic' },
  nav: {
    main: 'Main', decks: 'Presentations', sessions: 'Sessions', logIn: 'Log in', logOut: 'Log out', join: 'Join a session', skip: 'Skip to content',
  },
  retry: 'Check your connection and try again.',
  cancel: 'Cancel',
  people,
  kinds: {
    CONTENT: { name: 'Content', about: 'Title, text and an image' },
    CHOICE: { name: 'Poll', about: 'People pick from up to eight options' },
    WORDS: { name: 'Word cloud', about: 'Up to three words per person' },
    SCALE: { name: 'Rating', about: 'Statements rated from 1 to 5' },
    OPEN: { name: 'Open question', about: 'Answers in people’s own words' },
  } satisfies Record<Kind, { name: string; about: string }>,
  slide: {
    turnout: (n: number, of: number) => `${n} of ${of} have answered`,
    untitled: 'Untitled slide', option: (n: number) => `Option ${n}`, votes: (n: number) => (n === 1 ? '1 vote' : `${n} votes`),
    answers: (n: number) => (n === 1 ? '1 answer' : `${n} answers`), hidden: 'Results are hidden for now', noWords: 'Words appear here as they come in',
    noTexts: 'Answers appear here as they come in', deviation: (x: string) => `Standard deviation ± ${x}`, average: (x: string) => `${x} on average`, step: (step: number, n: string) => `${step}: ${n}`,
    remove: (text: string) => `Hide “${text}”`,
  },
  home: {
    title: 'Ask the whole room.',
    lede: 'Plenarly puts live polls, word clouds and audience questions into your presentation. People answer on their phones, without an app or an account.',
    create: 'Create account', open: 'Open presentations',
    demo: { question: 'When should the meeting start?', options: ['At 9:00', 'At 10:00', 'After lunch'], before: 'An example audience of 72. Cast your vote.', after: 'Your vote is in. You can still change your mind.' },
    kinds: 'What you can ask',
    kindsText: 'Every slide is one thought: something you say, or something you ask. Results build up on the big screen while answers come in.',
    samples: {
      welcome: ['Works council assembly', 'Agenda, news from the sites, and your questions.'], poll: ['Which topic comes first?', 'New shift plan', 'Renovation of building C', 'Training budget'],
      words: ['What makes a good meeting?', 'Preparation', 'An agenda', 'Honesty', 'Breaks', 'Decisions', 'Humour', 'Punctuality', 'Listening'],
      rating: ['How do you see the new office?', 'I can concentrate', 'I meet the right people', 'The way here is worth it'], low: 'Disagree', high: 'Agree',
      open: ['What should we stop doing?', 'Meetings without an agenda', 'Sending the same report to three departments', 'Deciding things after 5 pm'],
    },
    how: 'How a session runs',
    steps: [
      ['Write your slides', 'Mix content with questions. Changes are saved as you type.'],
      ['Show the code', 'People scan it or type six digits. You see the seats fill up.'],
      ['Talk about the answers', 'Results appear live, or stay hidden until you reveal them. Afterwards everything is there to read and download.'],
    ],
    qa: 'Questions from the back row, too',
    qaText: 'Throughout the session anybody can send in a question and support the ones they share. The most wanted move to the top. You mark them as answered or take them off the screen.',
    qaSamples: [['Will the canteen stay open during the renovation?', 34], ['Who decides about remote days?', 21], ['Can we get the slides afterwards?', 8]] as [string, number][],
    privacy: 'What happens to the answers',
    privacyText: [
      'Participants give no name and no email address. Their browser makes up a random number, so that a reload doesn’t count twice.',
      'Only the presenter’s account can open the results. Exports number people from 1 upwards.',
      'Deleting a session deletes its answers, questions and votes.',
      'With invitations, email addresses and answers are stored apart. Nobody can look up who answered what.',
    ],
    finale: 'Your next meeting has something to say.',
  },
  legal: {
    imprint: 'Legal notice', privacy: 'Privacy policy', provider: 'Provider', representative: 'Represented by', contact: 'Contact', email: 'Email', phone: 'Phone',
    register: 'Register entry', vatId: 'VAT ID', asOf: 'As of', missing: 'The operator of this installation has not entered their details yet.',
  },
  account: {
    menu: (name: string) => `Account of ${name}`, title: 'Profile and settings', profile: 'Profile', settings: 'Settings', failed: 'Your profile could not be loaded.',
    languageText: 'For everything you see in Plenarly in this browser.', password: 'Password', passwordText: 'You choose a new one on the sign-in page.', changePassword: 'Change password',
  },
  contact: {
    title: 'Write to us', email: 'Your email address', text: 'Your message', submit: 'Send message', sending: 'Sending …', sent: (x: string) => `Your message has been sent. We will reply to ${x}.`,
    many: 'Too many messages have been sent from your connection. Try again in an hour or write us an email.', failed: 'The message could not be sent. Try again or write us an email.',
  },
  join: { title: 'Join a session', code: 'Code on the big screen', submit: 'Join', unknown: 'No session is running with this code. Compare it with the big screen.' },
  decks: {
    create: 'New presentation', none: 'No presentations yet', noneText: 'Start with a poll or a few words of welcome. You can present as soon as the first slide is finished.',
    name: 'Title', slides: 'Slides', edited: 'Last edited', actions: 'Actions', untitled: 'Untitled presentation', incomplete: 'Incomplete',
    finishFirst: 'Finish the incomplete slides first', present: 'Present', duplicate: 'Duplicate', remove: 'Delete',
    sure: (title: string) => `Delete “${title}”?`, sureText: 'The slides can’t be restored. Results of past sessions stay.',
    failed: { load: 'Your presentations could not be loaded.', create: 'The presentation could not be created.', duplicate: 'The presentation could not be duplicated.', remove: 'The presentation could not be deleted.', open: 'The session could not be started.' },
  },
  invite: {
    who: 'Who can take part?', everybody: 'Everybody with the code', everybodyText: 'The big screen shows a QR code and six digits.', only: 'Invited people only', onlyText: 'Everybody gets a personal link by email. One vote each, and the answers stay anonymous.',
    unavailable: 'Not available, because this installation sends no emails.', addresses: 'Email addresses', example: 'anna@example.com\nBen Miller <ben@example.com>\n…', hint: 'Just paste them: from Excel, Outlook or any list. Separators don’t matter.',
    recognised: (n: number) => (n === 1 ? '1 address recognised' : `${n} addresses recognised`), doubles: (n: number) => (n === 1 ? '1 duplicate left out' : `${n} duplicates left out`), unclear: (n: number) => (n === 1 ? 'Not recognised and not invited:' : `${n} entries not recognised and not invited:`),
    tooMany: (left: number) => `You can send ${left} more invitations today.`, submit: (n: number) => (n === 0 ? 'Invite' : n === 1 ? 'Invite 1 person' : `Invite ${n} people`),
    more: 'Invite more people', moreText: 'Whoever is already invited gets no second email. The total goes up for everybody to see.', undelivered: (n: number): string => (n === 1 ? 'This email could not be sent:' : 'These emails could not be sent:'), retry: 'Try again', failed: 'The invitations could not be sent.',
  },
  editor: {
    title: 'Presentation title', slides: 'Slides', add: 'Add slide', preview: 'Preview', settings: 'Slide settings', heading: 'Title', question: 'Question', text: 'Text', more: 'Explanation (optional)',
    image: 'Image', addImage: 'Choose image', removeImage: 'Remove image', uploading: 'Uploading…', tooBig: 'The image is larger than 5 MB. Choose a smaller one.',
    wrongType: 'This file can’t be used. Choose a PNG, JPEG, WebP or GIF.', uploadFailed: 'The image could not be uploaded.',
    options: 'Options', statements: 'Statements', addOption: 'Add option', addStatement: 'Add statement', removeOption: (n: number) => `Remove ${n}`,
    chart: 'Show result as', bars: 'Bars', fan: 'Fan', fanNeedsOne: 'The fan shows parts of a whole. It is available when everyone picks one option.',
    multiple: 'People can pick several options', hideResults: 'Hide results until I reveal them', low: 'Label for 1', high: 'Label for 5',
    up: 'Move up', down: 'Move down', duplicate: 'Duplicate', remove: 'Delete', removed: 'Slide deleted.', undo: 'Undo',
    empty: 'This presentation has no slides yet.', saved: 'Saved', saving: 'Saving…', unsaved: 'Not saved.',
    conflict: 'This presentation was changed in another window. Reload to get that version; your latest changes here will be lost.', reload: 'Reload',
    unfinished: (n: number) => (n === 1 ? '1 slide is unfinished' : `${n} slides are unfinished`), missing: 'Unfinished', gone: 'This presentation doesn’t exist, or it belongs to another account.', back: 'To your presentations',
  },
  present: {
    invitedOnly: 'Invited people only', personalLink: 'Open the link in your email.', present: (n: number, of: number) => `${n} of ${of} here`, sending: (n: number, of: number) => `Sending emails: ${n} of ${of}`, sentAll: (n: number) => (n === 1 ? '1 email sent' : `${n} emails sent`), undelivered: (n: number) => (n === 1 ? '1 email could not be sent' : `${n} emails could not be sent`), inviteMore: 'Invite more people', checkMails: 'Check emails',
    joinAt: 'Join at', code: 'Code', qr: 'QR code to join', seated: (n: number) => (n === 0 ? 'Nobody is here yet' : `${people(n)} here`),
    start: 'Start', previous: 'Previous slide', next: 'Next slide', lobby: 'Join page', reveal: 'Reveal results', conceal: 'Hide results', questions: 'Questions', fullscreen: 'Full screen',
    end: 'End session', sure: 'End this session?', sureText: 'Phones disconnect and the code stops working. The results are saved.', confirm: 'End session',
    offline: 'No connection. Reconnecting…', noQuestions: 'No questions yet. People can ask on their phones.', closed: 'The audience can’t send questions at the moment.',
    acceptQuestions: 'Accept new questions', answered: 'Mark as answered', reopen: 'Mark as open', hide: 'Hide', close: 'Close questions', done: 'Answered',
    keys: 'Keys: arrows to move, R reveal, Q questions, F full screen', gone: 'This session doesn’t exist, or it belongs to another account.', back: 'To your sessions',
  },
  attend: {
    present: (n: number, of: number) => `${n} of ${of} here`, invitedOnly: 'Only for invited people', invitedOnlyText: 'Open the personal link from your invitation email. The code alone is not enough for this session.',
    waiting: 'You’re in', waitingText: 'The first slide appears here when the presenter starts.', look: 'Look at the big screen.', slide: 'Slide', questions: 'Questions',
    pickOne: 'Pick one', pickMany: 'Pick any number', send: 'Send', change: 'Change answer', sent: 'Your answer has been sent. You can still change it.', sentText: 'Sent',
    word: 'Your word', wordsLeft: (n: number) => (n === 1 ? '1 word left' : `${n} words left`), wordsDone: 'You’ve sent all your words.',
    answer: 'Your answer', textsLeft: (n: number) => (n === 1 ? '1 more answer possible' : `${n} more answers possible`), textsDone: 'You’ve sent all your answers.',
    ask: 'Your question', askHint: 'Everybody can read it, without a name.', submitQuestion: 'Send question', noQuestions: 'Nobody has asked anything yet.', closed: 'New questions are closed at the moment.',
    support: 'Support', supported: 'Supported', yours: 'Yours', done: 'Answered', offline: 'No connection. Reconnecting…',
    ended: 'The session is over', endedText: 'Thank you for taking part.', noSession: 'This session isn’t running', noSessionText: 'It may be over, or the code is wrong. Compare it with the big screen.', other: 'Enter another code',
    problems: {
      'moved-on': 'The presenter has moved on. Your answer came too late.', limit: 'You’ve reached the limit.', 'questions-closed': 'New questions are closed at the moment.',
      'too-fast': 'That was too fast. Wait a few seconds.', other: 'That didn’t work. Try again.',
    } as Record<string, string>,
  },
  sessions: {
    of: (n: number, of: number) => `${n} of ${of}`,
    none: 'No sessions yet', noneText: 'When you present, the results are kept here.', toDecks: 'To your presentations', name: 'Presentation', started: 'Started', people: 'Took part', running: 'Running',
    results: 'Results', resume: 'Continue presenting', remove: 'Delete', sure: (title: string) => `Delete “${title}”?`, sureText: 'All answers, questions and votes of this session will be deleted for good.',
    failed: { load: 'Your sessions could not be loaded.', remove: 'The session could not be deleted.' },
  },
  report: { turnout: (n: number, of: number) => `${n} of ${of} invited people took part`, csv: 'Download CSV', questions: 'Audience questions', noQuestions: 'Nobody asked a question.', answered: 'Answered', hidden: 'Hidden', slide: (n: number) => `Slide ${n}`, tookPart: (n: number) => `${people(n)} took part`, gone: 'These results don’t exist, or they belong to another account.' },
};

export type Texts = typeof en;
