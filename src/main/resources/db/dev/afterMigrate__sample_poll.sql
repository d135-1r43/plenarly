-- Dev mode only: a poll drawn as dots that is under way, to try out and comment on.
-- Take part at /s/202701, present it at /present/-3. Starts afresh after a restart when it was ended or deleted.
create temporary table sample as select $$[
  {"id": "p1", "kind": "CHOICE", "title": "Wann soll das Sommerfest stattfinden?", "text": null, "image": null, "options": ["Freitagabend", "Samstag", "Sonntag", "Gar nicht"], "multiple": false, "hideResults": false, "low": null, "high": null, "chart": "DOTS"}
]$$ as slides;

insert into deck (id, owner, version, title, slides, updated_at)
select -3, '6d1f0c0e-52a7-4c1b-9d3e-8a4b7f20c915', 0, 'Beispiel: Abstimmung mit Punkten', slides, now() from sample
on conflict (id) do nothing;

delete from live_session where id = -3 and (ended_at is not null or deck_id is null);

with started as (
    insert into live_session (id, owner, deck_id, code, presenter_key, title, slides, slide_index, revealed, shown, qa_open, started_at)
    select d.id, d.owner, d.id, '202701', 'only-for-local-development-poll', d.title, sample.slides, 0, '', 'p1', false, now()
    from deck d, sample where d.id = -3
    on conflict do nothing
    returning id
), votes (item, people) as (
    values (0, 19), (1, 27), (2, 11), (3, 4)
)
insert into answer (id, session_id, slide_id, participant, item, hidden, created_at)
select -1000 - row_number() over (), started.id, 'p1', 'sample-' || row_number() over (), item, false, now()
from started, votes, generate_series(1, people);

drop table sample;
