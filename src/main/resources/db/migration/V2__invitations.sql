-- How many people were invited. Null: everybody who knows the code can take part.
alter table live_session add column invited integer;

-- Who gets a mail. Deleted when the session ends.
create sequence invitation_seq increment by 50;
create table invitation (
    id         bigint       not null primary key,
    session_id bigint       not null references live_session on delete cascade,
    email      varchar(254) not null,
    state      varchar(10)  not null,
    unique (session_id, email)
);

-- What lets somebody in: a hash of the key in their personal link. Nothing here says whose it is, on purpose.
create table ticket (
    hash       varchar(64) not null primary key,
    session_id bigint      not null references live_session on delete cascade
);
create index ticket_by_session on ticket (session_id);

-- Keeps an account from sending masses of mail, even if it deletes its sessions
create table invitation_quota (
    owner varchar(255) not null,
    day   date         not null,
    mails integer      not null,
    primary key (owner, day)
);
