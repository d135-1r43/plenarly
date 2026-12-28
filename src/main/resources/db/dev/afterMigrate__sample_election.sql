-- Dev mode only: an election of a club's board that is under way, with ballots already cast, to try out and comment on.
-- Take part at /s/202700, present it at /present/-2. Starts afresh after a restart when it was ended or deleted.
-- The first election has votes, the second has not been shown, so it can still be changed while the session is running.
create temporary table sample as select $$[
  {"id": "e1", "kind": "ELECTION", "title": "Wer soll in den Vorstand?", "text": null, "image": null, "options": [], "multiple": false, "hideResults": true, "low": null, "high": null,
   "lists": [{"name": "Gemeinsam stark", "candidates": ["Anna Berger", "Ben Huber", "Cem Yilmaz", "Clara Vogt"]}, {"name": "Neue Wege", "candidates": ["Dora Lang", "Emil Kraus", "Fatma Demir", "Georg Maier"]}],
   "votes": 5, "perCandidate": 3, "mixed": true},
  {"id": "e2", "kind": "ELECTION", "title": "Wer prüft die Kasse?", "text": null, "image": null, "options": [], "multiple": false, "hideResults": true, "low": null, "high": null,
   "lists": [{"name": "", "candidates": ["Hanna Wolf", "Igor Petrov", "Jana Seidl"]}],
   "votes": 2, "perCandidate": 1, "mixed": true}
]$$ as slides;

insert into deck (id, owner, version, title, slides, updated_at)
select -2, '6d1f0c0e-52a7-4c1b-9d3e-8a4b7f20c915', 0, 'Beispiel: Mitgliederversammlung TSV Musterstadt', slides, now() from sample
on conflict (id) do nothing;

delete from live_session where id = -2 and (ended_at is not null or deck_id is null);

with started as (
    insert into live_session (id, owner, deck_id, code, presenter_key, title, slides, slide_index, revealed, shown, qa_open, started_at)
    select d.id, d.owner, d.id, '202700', 'only-for-local-development-election', d.title, sample.slides, 0, '', 'e1', false, now()
    from deck d, sample where d.id = -2
    on conflict do nothing
    returning id
), ballot (slide, votes) as (
    values ('e1', '{3,0,0,0,2,0,0,0}'::int[]), ('e1', '{3,2,0,0,0,0,0,0}'), ('e1', '{2,1,1,1,0,0,0,0}'), ('e1', '{0,0,0,0,3,2,0,0}'),
           ('e1', '{0,0,0,0,3,0,2,0}'), ('e1', '{1,0,0,0,1,1,1,1}'), ('e1', '{2,0,0,0,0,0,3,0}'), ('e1', '{0,3,0,2,0,0,0,0}'),
           ('e1', '{0,0,3,0,2,0,0,0}'), ('e1', '{3,0,0,1,0,0,1,0}'), ('e1', '{0,0,0,0,2,0,2,1}'), ('e1', '{1,1,1,1,1,0,0,0}'),
           ('e1', '{0,0,2,0,0,0,3,0}'), ('e1', '{3,0,0,0,0,0,0,0}'), ('e1', '{0,2,0,0,3,0,0,0}'), ('e1', '{2,0,0,0,1,0,2,0}'),
           ('e1', '{0,0,0,0,0,0,0,0}')
), numbered as (
    select slide, votes, 'sample-' || row_number() over (partition by slide) as participant from ballot
), picks as (
    select slide, participant, (at - 1)::int as item, amount
    from numbered, unnest(votes) with ordinality as v (amount, at) where amount > 0
    union all
    -- Abstained
    select slide, participant, null, 0 from numbered where 0 = all (votes)
)
insert into answer (id, session_id, slide_id, participant, item, amount, hidden, created_at)
select -row_number() over (), started.id, slide, participant, item, amount, false, now() from picks, started;

drop table sample;
