create sequence deck_seq increment by 50;
create table deck (
    id         bigint       not null primary key,
    owner      varchar(255) not null,
    version    integer      not null,
    title      varchar(100) not null,
    slides     text         not null,
    updated_at timestamp(6) with time zone not null
);
create index deck_by_owner on deck (owner, updated_at desc);

create table image (
    id           uuid         not null primary key,
    owner        varchar(255) not null,
    content_type varchar(20)  not null,
    data         bytea        not null,
    created_at   timestamp(6) with time zone not null
);
create index image_by_owner on image (owner);

-- One presentation in front of one audience. Slides are a copy, so editing the deck later doesn't change past results.
create sequence live_session_seq increment by 50;
create table live_session (
    id            bigint       not null primary key,
    owner         varchar(255) not null,
    code          varchar(6)   not null,
    presenter_key varchar(64)  not null,
    title         varchar(100) not null,
    slides        text         not null,
    slide_index   integer      not null,
    revealed      text         not null,
    qa_open       boolean      not null,
    started_at    timestamp(6) with time zone not null,
    ended_at      timestamp(6) with time zone
);
create index live_session_by_owner on live_session (owner, started_at desc);
-- Codes can be used again once a session is over
create unique index live_session_code on live_session (code) where ended_at is null;

-- A participant is a random id made up by the browser. Several picks, ratings or words are several rows.
create sequence answer_seq increment by 50;
create table answer (
    id          bigint      not null primary key,
    session_id  bigint      not null references live_session on delete cascade,
    slide_id    varchar(36) not null,
    participant varchar(36) not null,
    item        integer,
    amount      integer,
    text        varchar(250),
    hidden      boolean     not null,
    created_at  timestamp(6) with time zone not null
);
create index answer_by_slide on answer (session_id, slide_id);
create unique index answer_once on answer (session_id, slide_id, participant, item) where item is not null;

create sequence question_seq increment by 50;
create table question (
    id          bigint       not null primary key,
    session_id  bigint       not null references live_session on delete cascade,
    participant varchar(36)  not null,
    text        varchar(300) not null,
    state       varchar(10)  not null,
    created_at  timestamp(6) with time zone not null
);
create index question_by_session on question (session_id);

create table question_vote (
    question_id bigint      not null references question on delete cascade,
    participant varchar(36) not null,
    primary key (question_id, participant)
);
