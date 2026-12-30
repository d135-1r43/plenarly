"""Walks through the running Compose stack like two presenters and a visitor would. Standard library only."""
import html
import http.cookiejar
import json
import re
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = "http://localhost:8088"
ADMIN = "http://localhost:8190/auth/admin/master/console/"
MAILS = "http://localhost:8025/api/v1/"
DECK = {"title": "Smoke", "slides": [{"id": "a", "kind": "CHOICE", "title": "1+1?", "text": None, "image": None, "options": ["2", "3"],
                                      "multiple": False, "hideResults": False, "low": None, "high": None}]}


class LikeABrowser(http.cookiejar.DefaultCookiePolicy):
    """Browsers send Secure cookies to http://localhost, Python does not."""

    def return_ok_secure(self, cookie, request):
        return True


class Visitor:
    def __init__(self):
        self.http = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar(LikeABrowser())))

    def open(self, url, method="GET", data=None, headers=None):
        request = urllib.request.Request(urllib.parse.urljoin(BASE, url), method=method, data=data, headers=headers or {})
        try:
            response = self.http.open(request, timeout=20)
        except urllib.error.HTTPError as error:
            response = error
        return response.getcode(), response.read().decode(errors="replace"), response.geturl()

    def api(self, method, path, body=None):
        headers = {"X-Requested-With": "JavaScript", "Content-Type": "application/json"}
        status, text, _ = self.open("/api" + path, method, json.dumps(body).encode() if body else None, headers)
        return status, json.loads(text) if status < 300 and text else None

    def submit(self, page, fields):
        """Fills in the form on a page that open() returned."""
        _, text, url = page
        action = html.unescape(re.search(r'<form[^>]*action="([^"]+)"', text).group(1))
        return self.open(urllib.parse.urljoin(url, action), "POST", urllib.parse.urlencode(fields).encode())

    def register(self):
        name, password = "u" + secrets.token_hex(4), secrets.token_hex(10)
        email = name + "@example.test"
        self.submit(self.open("/api/auth/login?prompt=create"), {"username": name, "email": email})
        # With mails on, Keycloak only asks for a password once the address is confirmed
        confirmed = self.open(mail_to(email, "Confirm your email address"))
        _, _, landed = self.submit(confirmed, {"password-new": password, "password-confirm": password})
        check("registering leads to the presentations", landed, BASE + "/decks")
        check("the session belongs to the new user", self.api("GET", "/me"), (200, {"username": name, "email": email}))


def mail_to(address, subject):
    """Checks the newest mail to somebody and returns the link behind its button."""
    for _ in range(20):
        with urllib.request.urlopen(MAILS + "search?" + urllib.parse.urlencode({"query": f'to:"{address}"'})) as response:
            found = json.load(response)["messages"]
        if found:
            break
        time.sleep(.5)
    check("a mail arrives", [mail["Subject"] for mail in found[:1]], [subject])
    with urllib.request.urlopen(MAILS + "message/" + found[0]["ID"]) as response:
        mail = json.load(response)
    check("it has our look", BASE + "/mail/header.jpg" in mail["HTML"], True)
    link = html.unescape(re.search(r'<a href="([^"]+/login-actions/[^"]+)"', mail["HTML"]).group(1))
    check("its plain text has the same link", link in mail["Text"], True)
    return link


def check(what, got, wanted):
    if got != wanted:
        sys.exit(f"FAILED {what}: expected {wanted}, got {got}")
    print("ok    ", what)


visitor, alice, bob = Visitor(), Visitor(), Visitor()
check("the frontend is served", "<title>Plenarly</title>" in visitor.open("/")[1], True)
check("visitors have no presentations", visitor.api("GET", "/decks")[0], 499)
for private in ("/auth/admin/", "/auth/admin/realms", "/auth/metrics", "/q/health"):
    check(f"{private} is not public", visitor.open(private)[0], 404)
check("the admin console opens on the server itself", visitor.open(ADMIN)[0], 200)

alice.register()
bob.register()
status, deck = alice.api("POST", "/decks", DECK)
check("a deck is saved", status, 201)
path = f"/decks/{deck['id']}"
check("its owner sees it", len(alice.api("GET", "/decks")[1]), 1)
check("nobody else does", bob.api("GET", "/decks"), (200, []))
check("nobody else can read it", bob.api("GET", path)[0], 404)
check("nobody else can delete it", bob.api("DELETE", path)[0], 404)
status, session = alice.api("POST", "/sessions", {"deckId": deck["id"]})
check("a session starts", status, 201)
path = f"/sessions/{session['id']}"
check("its address is the public one", alice.api("GET", path)[1]["joinBase"], BASE)
check("nobody else can steer it", bob.api("GET", path)[0], 404)
check("the audience finds it without an account", visitor.api("GET", "/rooms/" + session["code"]), (200, {"exists": True}))
check("the session ends", alice.api("POST", path + "/end")[0], 204)
check("its code stops working", visitor.api("GET", "/rooms/" + session["code"]), (200, {"exists": False}))
check("its results stay", alice.api("GET", path + "/results")[0], 200)
alice.open("/api/auth/logout")
check("logging out ends the session", alice.api("GET", "/me")[0], 499)
