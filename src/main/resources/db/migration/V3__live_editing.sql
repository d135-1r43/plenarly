-- Which presentation a session was started from, so that changes to it can be brought into the running session
alter table live_session add column deck_id bigint references deck on delete set null;
create index live_session_by_deck on live_session (deck_id);

-- Ids of the slides that were on the screen, separated by spaces. They can't be changed without agreeing to lose their answers.
alter table live_session add column shown text not null default '';
