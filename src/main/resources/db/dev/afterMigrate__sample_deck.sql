-- Dev mode only: gives the account "dev" from keycloak/dev-users.json a presentation with every kind of slide. Flyway runs
-- this after every start, so the deck comes back when it was deleted, while edits to it survive. Real ids are positive.
insert into deck (id, owner, version, title, slides, updated_at)
values (-1, '6d1f0c0e-52a7-4c1b-9d3e-8a4b7f20c915', 0, 'Sample: spring all-hands', $$[
  {"id": "s1", "kind": "CONTENT", "title": "Spring all-hands", "text": "Where we stand, what comes next, and what you think about it.", "image": null, "options": [], "multiple": false, "hideResults": false, "low": null, "high": null},
  {"id": "s2", "kind": "CHOICE", "title": "Where should the summer event take place?", "text": null, "image": null, "options": ["By the lake", "On the roof terrace", "In the city park", "At the climbing hall"], "multiple": false, "hideResults": false, "low": null, "high": null},
  {"id": "s3", "kind": "WORDS", "title": "What does good collaboration need?", "text": null, "image": null, "options": [], "multiple": false, "hideResults": false, "low": null, "high": null},
  {"id": "s4", "kind": "SCALE", "title": "How do you see the past quarter?", "text": null, "image": null, "options": ["Our goals were clear", "I had time for focused work", "Decisions were explained well"], "multiple": false, "hideResults": true, "low": "Disagree", "high": "Agree"},
  {"id": "s5", "kind": "OPEN", "title": "What should we stop doing?", "text": null, "image": null, "options": [], "multiple": false, "hideResults": false, "low": null, "high": null}
]$$, now())
on conflict (id) do nothing;
