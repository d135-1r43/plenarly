package de.plenarly;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;

import org.junit.jupiter.api.Test;

import io.quarkus.test.junit.QuarkusTest;

@QuarkusTest
class LegalResourceTest {

    @Test
    void visitorsSeeWhoRunsThisWithoutSigningIn() {
        given().get("/api/legal").then().statusCode(200)
                .body("name", is("Test GmbH")).body("address", is("Teststraße 1, 12345 Teststadt")).body("email", is("mail@example.com"))
                // Left empty, as compose.yml does with everything that is not in .env
                .body("phone", nullValue()).body("vatId", nullValue()).body("accessLog", is(true));
    }
}
