package de.plenarly;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import io.quarkus.mailer.MockMailbox;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.http.ContentType;
import io.vertx.core.json.JsonObject;
import jakarta.inject.Inject;

/** Every test comes from its own IP address, because the form only takes a few messages from each. */
@QuarkusTest
class ContactResourceTest {

    @Inject
    MockMailbox mailbox;

    @BeforeEach
    void emptyMailbox() {
        mailbox.clear();
    }

    private static int send(String ip, String email, String text, String website) {
        return given().header("X-Forwarded-For", ip).contentType(ContentType.JSON)
                .body(new JsonObject().put("email", email).put("text", text).put("website", website).encode())
                .post("/api/contact").statusCode();
    }

    @Test
    void theOperatorGetsTheMessageAndCanReply() {
        given().get("/api/legal").then().body("contactForm", is(true));
        assertEquals(204, send("192.0.2.1", "visitor@example.org", "Hello,\nis there an <b>invoice</b>?", ""));
        var mails = mailbox.getMailsSentTo("mail@example.com");
        assertEquals(1, mails.size());
        assertTrue(mails.getFirst().getText().contains("Hello,\nis there an <b>invoice</b>?"));
        assertTrue(mails.getFirst().getHtml().contains("Hello,<br>is there an &lt;b&gt;invoice&lt;/b&gt;?"), mails.getFirst().getHtml());
        assertTrue(mails.getFirst().getHtml().contains("/mail/header.jpg"));
        assertEquals("visitor@example.org", mails.getFirst().getReplyTo());
    }

    @Test
    void programsAndNonsenseSendNothing() {
        assertEquals(204, send("192.0.2.2", "bot@example.org", "Buy now", "https://spam.example"));
        assertEquals(400, send("192.0.2.2", "nobody", "Hello", ""));
        assertEquals(400, send("192.0.2.2", "a@example.org\r\nBcc: b@example.org", "Hello", ""));
        assertEquals(400, send("192.0.2.2", "visitor@example.org", " ", ""));
        assertEquals(0, mailbox.getTotalMessagesSent());
    }

    @Test
    void oneAddressCannotFloodTheOperator() {
        for (int i = 0; i < 5; i++) {
            assertEquals(204, send("192.0.2.3", "visitor@example.org", "Message " + i, ""));
        }
        assertEquals(429, send("192.0.2.3", "visitor@example.org", "One too many", ""));
        assertEquals(204, send("192.0.2.4", "other@example.org", "Someone else", ""));
        assertEquals(6, mailbox.getTotalMessagesSent());
    }

    @Test
    void oneAddressCannotCloseTheFormForOthers() {
        for (int i = 0; i < 70; i++) {
            send("192.0.2.5", "visitor@example.org", "Message " + i, "");
        }
        assertEquals(5, mailbox.getTotalMessagesSent());
        assertEquals(204, send("192.0.2.6", "other@example.org", "Someone else", ""));
    }
}
