-- Dev mode only: ideas that were collected and are being voted on, to try out and comment on. The slide after it is an open question.
-- Take part at /s/202702, present it at /present/-4. Starts afresh after a restart when it was ended or deleted.
create temporary table sample as select $$[
  {"id": "i1", "kind": "IDEAS", "title": "Was sollten wir als Verein anpacken?", "text": null, "image": null, "options": [], "multiple": false, "hideResults": false, "low": null, "high": null, "votes": 3, "perCandidate": 2},
  {"id": "i2", "kind": "OPEN", "title": "Womit sollten wir aufhören?", "text": null, "image": null, "options": [], "multiple": false, "hideResults": false, "low": null, "high": null}
]$$ as slides;

insert into deck (id, owner, version, title, slides, updated_at)
select -4, '6d1f0c0e-52a7-4c1b-9d3e-8a4b7f20c915', 0, 'Beispiel: Ideen sammeln und wählen', slides, now() from sample
on conflict (id) do nothing;

delete from live_session where id = -4 and (ended_at is not null or deck_id is null);

with started as (
    insert into live_session (id, owner, deck_id, code, presenter_key, title, slides, slide_index, revealed, shown, steps, qa_open, started_at)
    select d.id, d.owner, d.id, '202702', 'only-for-local-development-ideas', d.title, sample.slides, 0, '', 'i1', 'i1:1', false, now()
    from deck d, sample where d.id = -4
    on conflict do nothing
    returning id
), idea (id, text, votes) as (
    values (1, 'Flutlicht für den Trainingsplatz', 14), (2, 'Schnupperwoche für Kinder', 11), (3, 'Vereinsheim streichen', 11), (4, 'Neue Trikots', 5),
           (5, 'Mehr Angebote für Ältere, zum Beispiel Gymnastik am Vormittag', 9), (6, 'Sommerfest mit den Nachbarvereinen', 6), (7, 'Bessere Webseite', 3), (8, 'Maskottchen', 1)
), ideas as (
    insert into answer (id, session_id, slide_id, participant, text, hidden, created_at)
    select -2000 + idea.id, started.id, 'i1', 'sample-' || idea.id, idea.text, false, now() from started, idea
), cast_votes as (
    -- 60 votes in a row, dealt out to 20 people. Nobody gets the same idea twice, because they are that far apart.
    select id, (row_number() over (order by id, n) - 1) % 20 + 1 as person from idea, generate_series(1, votes) n
)
insert into answer (id, session_id, slide_id, participant, idea, amount, hidden, created_at)
select -3000 - row_number() over (), started.id, 'i1', 'sample-' || person, -2000 + cast_votes.id, 1, false, now() from started, cast_votes;

drop table sample;
