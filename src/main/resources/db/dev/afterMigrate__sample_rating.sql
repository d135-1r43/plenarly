-- Dev mode only: a rating drawn as a spider's web that is under way, to try out and comment on.
-- Take part at /s/202703, present it at /present/-5. Starts afresh after a restart when it was ended or deleted.
create temporary table sample as select $$[
  {"id": "r1", "kind": "SCALE", "title": "Wie sehen Sie das vergangene Quartal?", "text": null, "image": null, "options": ["Unsere Ziele waren klar", "Ich hatte Zeit für konzentriertes Arbeiten", "Entscheidungen wurden gut erklärt", "Ich habe die nötige Unterstützung bekommen", "Die Technik hat funktioniert", "Ich konnte Neues lernen"], "multiple": false, "hideResults": false, "low": "Stimme nicht zu", "high": "Stimme voll zu", "chart": "WEB"}
]$$ as slides;

insert into deck (id, owner, version, title, slides, updated_at)
select -5, '6d1f0c0e-52a7-4c1b-9d3e-8a4b7f20c915', 0, 'Beispiel: Bewertung als Netz', slides, now() from sample
on conflict (id) do nothing;

delete from live_session where id = -5 and (ended_at is not null or deck_id is null);

with started as (
    insert into live_session (id, owner, deck_id, code, presenter_key, title, slides, slide_index, revealed, shown, qa_open, started_at)
    select d.id, d.owner, d.id, '202703', 'only-for-local-development-rating', d.title, sample.slides, 0, '', 'r1', false, now()
    from deck d, sample where d.id = -5
    on conflict do nothing
    returning id
), spread (item, amount, people) as (
    -- 40 people have rated every statement
    values (0, 1, 1), (0, 2, 3), (0, 3, 7), (0, 4, 15), (0, 5, 14),
           (1, 1, 11), (1, 2, 13), (1, 3, 8), (1, 4, 5), (1, 5, 3),
           (2, 1, 4), (2, 2, 8), (2, 3, 13), (2, 4, 10), (2, 5, 5),
           (3, 2, 2), (3, 3, 5), (3, 4, 14), (3, 5, 19),
           (4, 1, 14), (4, 2, 10), (4, 3, 6), (4, 4, 6), (4, 5, 4),
           (5, 1, 2), (5, 2, 6), (5, 3, 13), (5, 4, 12), (5, 5, 7)
), ratings as (
    select item, amount, row_number() over (partition by item order by amount, n) as person
    from spread, generate_series(1, people) n
)
insert into answer (id, session_id, slide_id, participant, item, amount, hidden, created_at)
select -5000 - row_number() over (), started.id, 'r1', 'sample-' || person, item, amount, false, now()
from started, ratings;

drop table sample;
