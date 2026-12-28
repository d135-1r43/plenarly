-- Votes on what people wrote themselves refer to that answer
alter table answer add column idea bigint references answer on delete cascade;
create index answer_by_idea on answer (idea) where idea is not null;
create unique index answer_idea_once on answer (session_id, slide_id, participant, idea) where idea is not null;

-- How far slides with several steps have come, as "slide:step" separated by spaces. Those that are missing are at the first step.
alter table live_session add column steps text not null default '';
