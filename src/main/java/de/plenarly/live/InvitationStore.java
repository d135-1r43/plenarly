package de.plenarly.live;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import de.plenarly.live.Invitation.State;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.core.Response.Status;

/** Who is invited to a session, and which personal links let somebody in. */
@ApplicationScoped
public class InvitationStore {

    @ConfigProperty(name = "plenarly.invitations.per-day", defaultValue = "500")
    int perDay;

    @Inject
    EntityManager em;

    /** How the mails are doing. */
    public record Mails(long pending, long sent, long failed) {
    }

    /** A mail to send now. Only here do an address and its key ever meet. */
    record Next(Long invitation, String email, String title, String code, Ticket ticket) {
    }

    /** Adds the addresses that aren't invited yet and returns how many those are. */
    @Transactional
    int add(Long session, String owner, List<String> emails) {
        Set<String> known = new HashSet<>();
        Invitation.<Invitation> list("sessionId", session).forEach(i -> known.add(i.email));
        List<String> fresh = emails.stream().map(e -> e.toLowerCase(Locale.ROOT)).filter(known::add).toList();
        charge(owner, fresh.size());
        for (String email : fresh) {
            Invitation i = new Invitation();
            i.sessionId = session;
            i.email = email;
            i.state = State.PENDING;
            i.persist();
        }
        em.createNativeQuery("update live_session set invited = invited + :n where id = :id").setParameter("n", fresh.size())
                .setParameter("id", session).executeUpdate();
        return fresh.size();
    }

    @Transactional
    int retry(Long session, String owner) {
        charge(owner, (int) Invitation.count("sessionId = ?1 and state = ?2", session, State.FAILED));
        return Invitation.update("state = ?1 where sessionId = ?2 and state = ?3", State.PENDING, session, State.FAILED);
    }

    int left(String owner) {
        List<?> used = em.createNativeQuery("select mails from invitation_quota where owner = :owner and day = :day")
                .setParameter("owner", owner).setParameter("day", today()).getResultList();
        return Math.max(0, perDay - (used.isEmpty() ? 0 : ((Number) used.getFirst()).intValue()));
    }

    private void charge(String owner, int mails) {
        if (mails == 0) {
            return;
        }
        int charged = mails > perDay ? 0 : em.createNativeQuery("""
                insert into invitation_quota as q (owner, day, mails) values (:owner, :day, :n)
                on conflict (owner, day) do update set mails = q.mails + :n where q.mails + :n <= :max""")
                .setParameter("owner", owner).setParameter("day", today()).setParameter("n", mails).setParameter("max", perDay)
                .executeUpdate();
        if (charged == 0) {
            throw new ClientErrorException("Too many invitations today", Status.TOO_MANY_REQUESTS);
        }
    }

    private static LocalDate today() {
        return LocalDate.now(ZoneOffset.UTC);
    }

    /** Takes the next address and creates its ticket. Null when there is nothing left to send or the session is over. */
    @Transactional
    synchronized Next next(Long session) {
        LiveSession s = LiveSession.findById(session);
        Invitation i = s == null || s.endedAt != null ? null
                : Invitation.<Invitation> find("sessionId = ?1 and state = ?2 order by id", session, State.PENDING).firstResult();
        if (i == null) {
            return null;
        }
        i.state = State.SENDING;
        Ticket ticket = Ticket.create();
        em.createNativeQuery("insert into ticket (hash, session_id) values (:hash, :session)").setParameter("hash", ticket.hash())
                .setParameter("session", session).executeUpdate();
        return new Next(i.id, i.email, s.title, s.code, ticket);
    }

    /** A link that never went out stops working, so that a second try doesn't make a second vote. */
    @Transactional
    void done(Next mail, boolean sent) {
        Invitation.update("state = ?1 where id = ?2", sent ? State.SENT : State.FAILED, mail.invitation());
        if (!sent) {
            em.createNativeQuery("delete from ticket where hash = :hash").setParameter("hash", mail.ticket().hash()).executeUpdate();
        }
    }

    @Transactional
    boolean admits(Long session, Ticket ticket) {
        return !em.createNativeQuery("select 1 from ticket where hash = :hash and session_id = :session")
                .setParameter("hash", ticket.hash()).setParameter("session", session).getResultList().isEmpty();
    }

    @Transactional
    Mails mails(Long session) {
        return new Mails(Invitation.count("sessionId = ?1 and state in (?2, ?3)", session, State.PENDING, State.SENDING),
                Invitation.count("sessionId = ?1 and state = ?2", session, State.SENT),
                Invitation.count("sessionId = ?1 and state = ?2", session, State.FAILED));
    }

    List<String> failed(Long session) {
        return Invitation.<Invitation> list("sessionId = ?1 and state = ?2 order by email", session, State.FAILED).stream().map(i -> i.email).toList();
    }

    /** The addresses have served their purpose once a session is over. */
    @Transactional
    void forget(Long session) {
        Invitation.delete("sessionId", session);
        em.createNativeQuery("delete from ticket where session_id = :session").setParameter("session", session).executeUpdate();
    }

    /**
     * After a restart. Keys only exist in memory while a mail is sent: untouched addresses can be tried again, but a mail that was
     * just on its way may have arrived, and a second one would be a second vote.
     */
    @Transactional
    void recover() {
        Invitation.update("state = ?1 where state = ?2", State.SENT, State.SENDING);
        Invitation.update("state = ?1 where state = ?2", State.FAILED, State.PENDING);
        em.createNativeQuery("delete from invitation_quota where day < :day").setParameter("day", today()).executeUpdate();
    }
}
