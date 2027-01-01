# Plenarly

Live polls, word clouds, ratings, open questions and audience Q&A inside a presentation. The presenter shows the slides on
a big screen; the audience answers on their phones, without an app or an account.

- **Slides:** content (title, text, image), poll, election, word cloud, rating from 1 to 5, open question. Ratings are drawn
  as curves or, from three statements on, as a spider's web of the averages
- **Elections:** up to 60 candidates, in one or several lists, and a number of votes per person. Optionally several votes for the
  same candidate (cumulative voting) and votes across lists. People can abstain. Showing the result closes the election
- **Presenting:** full screen, keyboard and clicker control, results that stay hidden until they are revealed
- **Invited people only:** instead of a public code, everybody on a list of email addresses gets a personal link. One link is one
  vote, answers stay anonymous, and everybody sees how many of the invited are there and have answered
- **Audience questions:** open throughout the session, with votes; the presenter marks them as answered or hides them
- **Afterwards:** results per session, CSV export, deletion with everything that belongs to it
- **Languages:** English and German. The app follows the browser until somebody picks a language, in the profile or at the foot of the public pages.
  Texts are in `src/main/webui/src/i18n/`, those of the sign-in pages in `keycloak/themes/plenarly/login/messages/`.

## Run it for development

Needs JDK 25+, Node and Docker.

```bash
./mvnw quarkus:dev
```

This also starts Postgres and Keycloak from `compose-devservices.yml`. Open <http://localhost:8090> and log in as `dev` with
the password `plenarly-dev`, or register (any address works, Keycloak sends no mail here). The app's own mails, such as invitations, end up at
<http://localhost:8025>. Phones must be on the same network; the join
page shows this computer's LAN address. Present from `localhost`: the login only accepts that address in development.

**Changing a running presentation:** *Bearbeiten* on the presenter's screen opens the editor. The audience sees changes after *Live
übernehmen*, not while somebody types. Slides nobody has seen or answered can be changed freely. The others are locked; changing or
deleting one takes an explicit confirmation, deletes its answers, and people answer again.

**Starting with unfinished slides:** a presentation needs at least one slide, but not all of them have to be complete, for example when the
candidates of an election are only named at the meeting. Such a slide says on the big screen and the phones that it is still being
prepared, and takes no answers. *Bearbeiten* opens the editor at the slide on the screen; fill it in and press *Live übernehmen*.
Unfinished slides are never locked, and others may stay unfinished.

**Ideas:** a slide in three steps: collect answers, vote on them, show the ranking. *Next* on the presenter's screen goes through
them. How many votes everybody has, and whether several may go to the same answer, is set in the editor. Any open question becomes
one, and back, with the checkbox *Danach über die Antworten abstimmen*. That works in a running session, too; the answers stay
unless somebody has voted already.

**Typing:** while people write an answer, the big screen says how many, and answers to open questions get skeletons where the next
ones will appear. Only the fact that somebody is typing leaves the phone, never the text, and nothing about it is stored.

For an audience without phones, use *Bots* at the bottom of the presenter's screen: they join, answer every slide and ask
questions. *Entfernen* removes them with everything they said. They exist in development and tests only, never in a production
build, and not in sessions for invited people.

Every result slide with sample answers, for design work: `/demo/poll`, `/demo/fan`, `/demo/dots`, `/demo/words`, `/demo/rating`, `/demo/web`,
`/demo/open`, `/demo/ideas`, `/demo/election` and `/demo/election-lists`. They exist in development only.

The `dev` account always has sample presentations, from `src/main/resources/db/dev/`. One is an election that is under way,
with ballots already cast: vote at `/s/202700`, present it at `/present/-2`. Another is a poll drawn as dots, at
`/s/202701` and `/present/-3`, and one collects ideas and votes on them, at `/s/202702` and `/present/-4`.
A rating drawn as a web is at `/s/202703` and `/present/-5`. Development data lives in `.dev-db/`;
delete that folder to start over. Keycloak's admin console is at <http://localhost:8190/auth/admin> (admin / admin).

| Port | Used by |
| --- | --- |
| 8090 | The app in development |
| 5174 | Vite, behind the app |
| 5434 | Postgres |
| 8190 | Keycloak |
| 8025, 1025 | Mailpit, which catches the app's mails |

```bash
./mvnw test   # starts its own throwaway Postgres, needs no Keycloak
npm --prefix src/main/webui run check   # types, linter and tests of the frontend; every build runs it too
```

To be several participants on one computer, use private windows: a browser counts as one person per session.

## How it works

Quarkus serves the API, the WebSocket and the React app (through Quinoa) from one process.

- **Everything is in Postgres,** including the current slide and every answer. After a restart browsers reconnect and carry on.
- **`Rooms` knows who is connected.** Any change marks a session as dirty; 150 ms later everybody gets a fresh view, so
  hundreds of simultaneous answers become a few updates. Connections are only known to one process: run a single instance.
- **Hidden results never leave the server** until they are revealed or the session ends. That includes the results page and the CSV
  of a running session, which don't say how an open vote on ideas is going either.
- **Presenters** are Keycloak users. The browser only holds an encrypted, http-only cookie.
- **Participants** are a random id that their browser makes up per session. Clearing the browser's data makes a new person, so
  this is no substitute for a formal or binding vote.
- **Invited participants** are identified by the key in their personal link. The key follows the `#`, so no server logs it, and
  the database only has a hash of it (`ticket`) that is not connected to the address (`invitation`). The random id at the answers
  is another hash of the key: it can't be traced back without the link. Addresses and tickets are deleted when the session ends;
  the number of invited people stays. The CSV has no person and no time, and only exists after the end, because comparing two of them would give both away. Limits: whoever delivers the mails sees the links, a
  forwarded link is a forwarded vote, a lost link can't be replaced, and in very small groups answers can be guessed.
- **Images:** the browser shrinks JPEG and PNG files over 400 kB to at most 1920 pixels before the upload, because every phone
  loads them at the same moment.
- **Limits against abuse:** 300 wrong codes per IP address in ten minutes (`plenarly.wrong-codes`), 5000 browsers per session
  (`plenarly.max-people`), 300 open questions per session, of which the 100 with the most votes are shown, 500 presentations and
  200 MB of images per account (`plenarly.images.per-account`). There is no limit on connections per IP address, because a
  whole audience often shares one.
- **Sessions** end when the presenter ends them, or by themselves after seven days.

| Address | For |
| --- | --- |
| `/api/decks`, `/api/images`, `/api/sessions` | The signed-in presenter. `GET /api/images/{id}` is public |
| `/api/rooms/{code}` | Whether a session is running |
| `/api/legal` | Who runs this installation |
| `/api/contact` | The contact form of the legal notice: at most 5 messages an hour per IP address, 60 in total |
| `/ws/{code}` | The live session, see `RoomSocket` and `ClientMessage` |

Guides: [WebSockets Next](https://quarkus.io/guides/websockets-next-reference),
[Hibernate with Panache](https://quarkus.io/guides/hibernate-orm-panache),
[OpenID Connect](https://quarkus.io/guides/security-oidc-code-flow-authentication),
[Mailer](https://quarkus.io/guides/mailer-reference),
[Bucket4j](https://docs.quarkiverse.io/quarkus-bucket4j/dev/),
[Quinoa](https://docs.quarkiverse.io/quarkus-quinoa/dev/)

## Deploy

You need a server with Docker and a domain pointing at it, with ports 80 and 443 open. The image comes from
`ghcr.io/d135-1r43/plenarly`, which the CI workflow publishes from `main` and from version tags.

```bash
cp .env.example .env          # set PUBLIC_URL and the secrets
docker compose up -d
```

That starts Caddy (automatic HTTPS), the app, Keycloak and Postgres. Only Caddy is reachable from outside.

- **Try it locally first:** build the image with `docker build -t ghcr.io/d135-1r43/plenarly:local .`, then set
  `PLENARLY_VERSION=local`, `PUBLIC_URL=http://localhost:8088` and `HTTP_PORT=8088`.
- **Mail:** without it, anyone can register with an address that isn't theirs, and nobody can reset a password. For a
  public site set `MAIL_ENABLED=true` and the `SMTP_*` values before the first start.
  Invitations need it too; an account can send 500 a day (`INVITATIONS_PER_DAY`), all accounts together 2000 (`INVITATIONS_PER_DAY_TOTAL`). Check your mail
  provider's own limits.
  The mails' look is in `keycloak/themes/plenarly/email` and, for the contact form, `src/main/resources/templates`.
- **Legal notice and privacy policy:** `/impressum` and `/datenschutz` show the `LEGAL_*` values from `.env`. The privacy policy
  describes what this code does; adapt `pages/Legal.tsx` if you change that or add analytics or other services.
- **Admin console:** only reachable from the server itself. Open a tunnel with
  `ssh -L 8190:localhost:8190 your-server`, then go to <http://localhost:8190/auth/admin>, user `admin`.
- **Later changes:** `PUBLIC_URL`, `OIDC_CLIENT_SECRET` and the mail settings are copied into Keycloak when it first
  starts. After that, change them in the admin console too.
- **Backup:** `docker compose exec postgres pg_dumpall -U postgres > backup.sql` contains all accounts, decks and results.

## plenarly.de

[compose.coolify.yml](compose.coolify.yml) describes what runs on plenarly.de, down to the exact image. Nobody deploys by hand:

1. Push to `main`. GitHub Actions tests, builds and publishes the image.
2. The workflow writes that image into `compose.coolify.yml` and commits it as `Deploy <commit>`.
3. Coolify sees the commit and deploys it.

To go back, `git revert` the last `Deploy` commit and push. The next push to `main` deploys the newest code again. The
database is not rolled back.

Secrets and personal details are set in Coolify; the file's first lines list them.

## Release

`./mvnw release:prepare` sets the version, tags it and pushes. The tag publishes the image and creates the GitHub release.

## Licence

[MIT](LICENSE). The typefaces Archivo and Source Sans 3 have their own licence, the SIL Open Font
License; both texts are in `keycloak/themes/plenarly/login/resources/fonts/`.
